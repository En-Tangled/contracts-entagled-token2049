const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("🏁 End Auction Test on Arbitrum Sepolia...\n");

  const deployment = JSON.parse(fs.readFileSync("deployment-arbitrum-sepolia.json", "utf8"));
  const auctionAddress = deployment.contracts.MeetingAuction;

  const MeetingAuction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = await MeetingAuction.attach(auctionAddress);

  const [deployer] = await hre.ethers.getSigners();
  const bidderPrivateKey = process.env.BIDDER_PRIVATE_KEY;
  const bidder = new hre.ethers.Wallet(bidderPrivateKey, hre.ethers.provider);

  // Deploy BlockTest to get L2 block number
  const BlockTest = await hre.ethers.getContractFactory("BlockTest");
  const blockTest = await BlockTest.deploy();
  await blockTest.deployed();

  // Get auction ID (assuming it's 3 from previous test)
  const auctionId = 3;
  
  console.log("Checking auction", auctionId, "...");
  const auctionDetails = await auction.getAuction(auctionId);
  
  if (auctionDetails.ended) {
    console.log("❌ Auction already ended");
    return;
  }

  const currentL2Block = await blockTest.getBlockNumber();
  const blocksRemaining = auctionDetails.endBlock.toNumber() - currentL2Block.toNumber();
  
  console.log("\n⏳ Auction Status:");
  console.log("   Current L2 Block:", currentL2Block.toString());
  console.log("   End Block (L2):", auctionDetails.endBlock.toString());
  console.log("   Blocks Remaining:", blocksRemaining);
  console.log("   Can End:", blocksRemaining <= 0);

  if (blocksRemaining > 0) {
    console.log(`\n⏰ Wait ${blocksRemaining} more blocks (~${Math.round(blocksRemaining * 0.25)} seconds)`);
    return;
  }

  console.log("\n🏁 Ending auction...");
  const hostBalanceBefore = await deployer.getBalance();
  console.log("   Host balance before:", hre.ethers.utils.formatEther(hostBalanceBefore), "ETH");

  const tx = await auction.connect(deployer).endAuction(auctionId);
  const receipt = await tx.wait();
  console.log("✅ Auction ended!");
  console.log("   Gas used:", receipt.gasUsed.toString());

  const hostBalanceAfter = await deployer.getBalance();
  console.log("   Host balance after:", hre.ethers.utils.formatEther(hostBalanceAfter), "ETH");

  // Calculate host earnings (90% of winning bid)
  const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);
  const netChange = hostBalanceAfter.sub(hostBalanceBefore).add(gasCost);
  console.log("   Host received (excluding gas):", hre.ethers.utils.formatEther(netChange), "ETH");

  const endEvent = receipt.events.find(e => e.event === "AuctionEnded");
  if (endEvent) {
    console.log("\n🎉 Auction Results:");
    console.log("   Winner:", endEvent.args.winner);
    console.log("   Winning Bid:", hre.ethers.utils.formatEther(endEvent.args.amount), "ETH");
    console.log("   NFT Token ID:", endEvent.args.nftTokenId.toString());
    
    // Calculate platform fee (10%)
    const platformFee = endEvent.args.amount.mul(1000).div(10000);
    const hostShare = endEvent.args.amount.sub(platformFee);
    console.log("   Platform Fee (10%):", hre.ethers.utils.formatEther(platformFee), "ETH");
    console.log("   Host Share (90%):", hre.ethers.utils.formatEther(hostShare), "ETH");
  }

  // Check NFT ownership
  const nftBalance = await auction.balanceOf(bidder.address);
  console.log("\n🎨 NFT Status:");
  console.log("   Winner NFT Balance:", nftBalance.toString());

  if (nftBalance.gt(0)) {
    const tokenId = endEvent.args.nftTokenId;
    const nftOwner = await auction.ownerOf(tokenId);
    console.log("   NFT Owner:", nftOwner);
    console.log("   Correct owner:", nftOwner === bidder.address);
    
    const tokenURI = await auction.tokenURI(tokenId);
    console.log("   Token URI:", tokenURI);
  }

  // Final bid status
  const finalBidStatus = await auction.getUserBidStatus(auctionId, bidder.address);
  console.log("\n✅ Final Bid Status:");
  console.log("   Status:", finalBidStatus.status);
  console.log("   Has Won:", finalBidStatus.hasWon);

  console.log("\n✅ Test complete!");
  console.log(`\n🔗 https://sepolia.arbiscan.io/address/${auctionAddress}`);
  console.log(`🔗 https://sepolia.arbiscan.io/tx/${receipt.transactionHash}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Error:", error.message);
    process.exit(1);
  });
