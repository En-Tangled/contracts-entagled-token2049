const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("🧪 Complete Flow Test on Arbitrum Sepolia (FIXED)...\n");

  const deployment = JSON.parse(fs.readFileSync("deployment-arbitrum-sepolia.json", "utf8"));
  const auctionAddress = deployment.contracts.MeetingAuction;

  const MeetingAuction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = await MeetingAuction.attach(auctionAddress);

  const [deployer] = await hre.ethers.getSigners();
  const bidderPrivateKey = process.env.BIDDER_PRIVATE_KEY;
  const bidder = new hre.ethers.Wallet(bidderPrivateKey, hre.ethers.provider);

  console.log("Host:", deployer.address);
  console.log("Bidder:", bidder.address);

  // Fund bidder if needed
  const bidderBalance = await bidder.getBalance();
  if (bidderBalance.lt(hre.ethers.utils.parseEther("0.05"))) {
    console.log("\n💸 Funding bidder...");
    const fundTx = await deployer.sendTransaction({
      to: bidder.address,
      value: hre.ethers.utils.parseEther("0.05")
    });
    await fundTx.wait();
    console.log("✅ Bidder funded!");
  }

  // Deploy BlockTest to get actual L2 block number
  console.log("\n📦 Deploying BlockTest to get L2 block number...");
  const BlockTest = await hre.ethers.getContractFactory("BlockTest");
  const blockTest = await BlockTest.deploy();
  await blockTest.deployed();
  
  const l2BlockNumber = await blockTest.getBlockNumber();
  console.log("  L2 Block Number:", l2BlockNumber.toString());

  // Create auction
  console.log("\n📝 Step 1: Creating auction (60 blocks duration)...");
  const tx1 = await auction.connect(deployer).createAuction(
    deployer.address,
    "testuser" + Date.now(),
    60,
    hre.ethers.utils.parseEther("0.01"),
    "QmTest123",
    30,
    "Test Seller",
    "Test Event",
    Math.floor(Date.now() / 1000) + 86400,
    Math.floor(Date.now() / 1000) + 86400,
    Math.floor(Date.now() / 1000) + 90000,
    "https://example.com/profile.jpg"
  );

  const receipt1 = await tx1.wait();
  const event1 = receipt1.events.find(e => e.event === "AuctionCreated");
  const auctionId = event1.args.auctionId;
  console.log("✅ Auction created! ID:", auctionId.toString());

  let auctionDetails = await auction.getAuction(auctionId);
  console.log("   Reserve Price:", hre.ethers.utils.formatEther(auctionDetails.reservePrice), "ETH");
  console.log("   End Block (L2):", auctionDetails.endBlock.toString());

  // Get L2 block at creation
  await blockTest.recordBlock();
  const l2BlockAtCreation = await blockTest.lastBlockNumber();
  console.log("   L2 Block at creation:", l2BlockAtCreation.toString());
  console.log("   Expected end block:", l2BlockAtCreation.toNumber() + 60);
  console.log("   Actual end block:", auctionDetails.endBlock.toString());
  console.log("   ✅ Block calculation correct:", auctionDetails.endBlock.toNumber() === l2BlockAtCreation.toNumber() + 60);

  // Place first bid
  console.log("\n💰 Step 2: Bidder places first bid (0.01 ETH)...");
  const tx2 = await auction.connect(bidder).placeBid(auctionId, {
    value: hre.ethers.utils.parseEther("0.01")
  });
  await tx2.wait();
  console.log("✅ First bid placed!");

  auctionDetails = await auction.getAuction(auctionId);
  console.log("   Highest Bid:", hre.ethers.utils.formatEther(auctionDetails.highestBid), "ETH");
  console.log("   Highest Bidder:", auctionDetails.highestBidder);

  // Place second bid
  console.log("\n💰 Step 3: Bidder increases bid (adding 0.01 ETH)...");
  const tx3 = await auction.connect(bidder).placeBid(auctionId, {
    value: hre.ethers.utils.parseEther("0.01")
  });
  await tx3.wait();
  console.log("✅ Second bid placed!");

  auctionDetails = await auction.getAuction(auctionId);
  console.log("   Highest Bid:", hre.ethers.utils.formatEther(auctionDetails.highestBid), "ETH");

  // Get bid history
  const bidHistory = await auction.getBidHistory(auctionId);
  console.log("\n📊 Bid History:");
  console.log("   Total Bids:", bidHistory.length);
  for (let i = 0; i < bidHistory.length; i++) {
    console.log(`   Bid ${i + 1}:`, hre.ethers.utils.formatEther(bidHistory[i].amount), "ETH");
  }

  // Get user stats
  const userStats = await auction.getUserBidStats(auctionId, bidder.address);
  console.log("\n📈 Bidder Stats:");
  console.log("   Bid Count:", userStats.bidCount.toString());
  console.log("   Current Bid:", hre.ethers.utils.formatEther(userStats.currentBid), "ETH");

  const bidStatus = await auction.getUserBidStatus(auctionId, bidder.address);
  console.log("\n🎯 Bid Status:");
  console.log("   Status:", bidStatus.status);
  console.log("   User Bid:", hre.ethers.utils.formatEther(bidStatus.userBidAmount), "ETH");

  // Check if can end (using L2 block number)
  const currentL2Block = await blockTest.getBlockNumber();
  const blocksRemaining = auctionDetails.endBlock.toNumber() - currentL2Block.toNumber();
  console.log("\n⏳ Auction Status:");
  console.log("   Current L2 Block:", currentL2Block.toString());
  console.log("   End Block (L2):", auctionDetails.endBlock.toString());
  console.log("   Blocks Remaining:", blocksRemaining);
  console.log("   Estimated time:", Math.round(blocksRemaining * 0.25), "seconds");

  if (blocksRemaining <= 0) {
    console.log("\n🏁 Step 4: Ending auction...");
    const hostBalanceBefore = await deployer.getBalance();
    
    const tx4 = await auction.connect(deployer).endAuction(auctionId);
    const receipt4 = await tx4.wait();
    console.log("✅ Auction ended!");

    const hostBalanceAfter = await deployer.getBalance();
    const hostReceived = hostBalanceAfter.sub(hostBalanceBefore).add(receipt4.gasUsed.mul(receipt4.effectiveGasPrice));
    console.log("   Host received (excluding gas):", hre.ethers.utils.formatEther(hostReceived), "ETH");

    const endEvent = receipt4.events.find(e => e.event === "AuctionEnded");
    if (endEvent) {
      console.log("\n🎉 Results:");
      console.log("   Winner:", endEvent.args.winner);
      console.log("   Amount:", hre.ethers.utils.formatEther(endEvent.args.amount), "ETH");
      console.log("   NFT ID:", endEvent.args.nftTokenId.toString());
    }

    const nftBalance = await auction.balanceOf(bidder.address);
    console.log("\n🎨 NFT:");
    console.log("   Bidder NFT Balance:", nftBalance.toString());
    
    if (nftBalance.gt(0)) {
      const tokenId = auctionDetails.nftTokenId;
      const tokenURI = await auction.tokenURI(tokenId);
      console.log("   Token URI:", tokenURI);
    }
  } else {
    console.log(`\n⏰ Auction still active. Wait ${blocksRemaining} L2 blocks (~${Math.round(blocksRemaining * 0.25)} seconds)`);
    console.log("\n💡 Note: On Arbitrum, L2 blocks are produced every ~0.25 seconds");
    console.log("   You can end the auction after the end block is reached");
  }

  console.log("\n✅ Test complete!");
  console.log(`\n🔗 https://sepolia.arbiscan.io/address/${auctionAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Error:", error.message);
    process.exit(1);
  });
