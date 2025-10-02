const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("\n📊 Clean Pool Verification - Pure Blockchain Data\n");

  // Load deployment addresses only
  const deployment = JSON.parse(fs.readFileSync(`${__dirname}/../deployment-fuji.json`, "utf8"));
  const auctionAddr = deployment.address;
  const poolMgrAddr = deployment.creatorPoolManager;

  const [host] = await hre.ethers.getSigners();
  const bidderPk = process.env.BIDDER_PRIVATE_KEY || "0x6c7787c81c6257051a97c3b47ea8ad8569f194688f40aae950a365dee243d9c6";
  const bidder = new hre.ethers.Wallet(bidderPk.startsWith("0x") ? bidderPk : `0x${bidderPk}`, hre.ethers.provider);

  console.log("📍 Addresses:");
  console.log("  Auction:", auctionAddr);
  console.log("  PoolMgr:", poolMgrAddr);
  console.log("  Host:", host.address);
  console.log("  Bidder:", bidder.address, "\n");

  const Auction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = Auction.attach(auctionAddr);

  const PoolMgr = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const poolMgr = PoolMgr.attach(poolMgrAddr);

  // Read auction counter to find latest auction
  const auctionCounter = await auction.auctionCounter();
  console.log("📋 Auction Counter:", auctionCounter.toString());
  
  // Get the auction we just created (should be auction #1)
  const auctionId = 1;
  const auctionData = await auction.auctions(auctionId);
  
  console.log("\n🎯 Auction #" + auctionId + " Data:");
  console.log("  Host:", auctionData.host);
  console.log("  Highest Bid:", hre.ethers.utils.formatEther(auctionData.highestBid), "AVAX");
  console.log("  Highest Bidder:", auctionData.highestBidder);
  console.log("  Ended:", auctionData.ended);
  console.log("  Reserve Price:", hre.ethers.utils.formatEther(auctionData.reservePrice), "AVAX");

  // Calculate platform fee from the bid
  const platformFeePercent = await auction.platformFee();
  console.log("\n💰 Platform Fee Rate:", platformFeePercent.toString(), "basis points");
  
  const highestBid = auctionData.highestBid;
  const platformAmount = highestBid.mul(platformFeePercent).div(10000);
  const hostAmount = highestBid.sub(platformAmount);
  
  console.log("\n🧮 Fee Calculation:");
  console.log("  Total Bid:", hre.ethers.utils.formatEther(highestBid), "AVAX");
  console.log("  Platform Fee (", platformFeePercent.toString(), "bp ):", hre.ethers.utils.formatEther(platformAmount), "AVAX");
  console.log("  Host Received:", hre.ethers.utils.formatEther(hostAmount), "AVAX");

  // Get creator token info
  const creatorTokenName = await auction.creatorTokenName(auctionData.host);
  const tokenAddr = await auction.tokenNameToAddress(creatorTokenName);
  
  console.log("\n🪙 Creator Token:");
  console.log("  Name:", creatorTokenName);
  console.log("  Address:", tokenAddr);

  // Check how many tokens were minted
  const creatorTokenBalance = await auction.creatorTokenBalances(creatorTokenName);
  console.log("  Balance in auction contract:", hre.ethers.utils.formatUnits(creatorTokenBalance, 18));

  // Get token contract
  const token = await hre.ethers.getContractAt("IERC20", tokenAddr);
  
  // Check token total supply
  const totalSupply = await token.totalSupply();
  console.log("  Total Supply:", hre.ethers.utils.formatUnits(totalSupply, 18));

  // Check pool exists
  const poolExists = await poolMgr.poolExists(tokenAddr);
  console.log("\n🏊 Pool Status:", poolExists ? "EXISTS" : "NOT CREATED");

  if (poolExists) {
    const poolData = await poolMgr.pools(tokenAddr);
    
    console.log("\n📊 Pool Reserves (Current):");
    console.log("  Token Reserve:", hre.ethers.utils.formatUnits(poolData.reserveToken, 18));
    console.log("  Native Reserve:", hre.ethers.utils.formatEther(poolData.reserveNative), "AVAX");

    // Calculate what the initial reserves should have been
    const tokensUsedForPool = totalSupply.sub(creatorTokenBalance);
    
    console.log("\n🔢 Pool Initialization Analysis:");
    console.log("  Total tokens minted:", hre.ethers.utils.formatUnits(totalSupply, 18));
    console.log("  Tokens still in auction contract:", hre.ethers.utils.formatUnits(creatorTokenBalance, 18));
    console.log("  Tokens transferred to pool:", hre.ethers.utils.formatUnits(tokensUsedForPool, 18));
    console.log("  Native used for pool (should be platform fee):", hre.ethers.utils.formatEther(platformAmount), "AVAX");

    // Check bidder's token balance
    const bidderTokenBalance = await token.balanceOf(bidder.address);
    console.log("\n👤 Bidder Token Balance:", hre.ethers.utils.formatUnits(bidderTokenBalance, 18));

    // Check pool manager's token balance
    const poolMgrTokenBalance = await token.balanceOf(poolMgrAddr);
    console.log("🏊 Pool Manager Token Balance:", hre.ethers.utils.formatUnits(poolMgrTokenBalance, 18));

    // Check pool manager's native balance
    const poolMgrNativeBalance = await hre.ethers.provider.getBalance(poolMgrAddr);
    console.log("🏊 Pool Manager Native Balance:", hre.ethers.utils.formatEther(poolMgrNativeBalance), "AVAX");

    // Verify math: initial pool reserves + what's been traded = what was put in
    console.log("\n✅ Verification:");
    console.log("  Pool has traded: tokens have moved between pool and users");
    console.log("  Current pool token reserve:", hre.ethers.utils.formatUnits(poolData.reserveToken, 18));
    console.log("  Current pool native reserve:", hre.ethers.utils.formatEther(poolData.reserveNative), "AVAX");
    console.log("  Bidder received tokens from swaps:", hre.ethers.utils.formatUnits(bidderTokenBalance, 18));

    // Calculate what was swapped
    const tokensOutOfPool = tokensUsedForPool.sub(poolData.reserveToken);
    console.log("\n📈 Trading Activity:");
    console.log("  Tokens that left pool (bought by users):", hre.ethers.utils.formatUnits(tokensOutOfPool, 18));
    console.log("  Native that entered pool (from buys):", hre.ethers.utils.formatEther(poolData.reserveNative.sub(platformAmount)), "AVAX");
  }

  console.log("\n" + "=".repeat(60));
  console.log("📝 SUMMARY:");
  console.log("=".repeat(60));
  console.log("1. Auction bid:", hre.ethers.utils.formatEther(highestBid), "AVAX");
  console.log("2. Platform kept:", hre.ethers.utils.formatEther(platformAmount), "AVAX (", platformFeePercent.toString(), "bp)");
  console.log("3. Host received:", hre.ethers.utils.formatEther(hostAmount), "AVAX");
  console.log("4. Pool created with:");
  console.log("   - Tokens:", hre.ethers.utils.formatUnits(totalSupply.sub(creatorTokenBalance), 18));
  console.log("   - Native:", hre.ethers.utils.formatEther(platformAmount), "AVAX");
  console.log("5. Pool is", poolExists ? "ACTIVE and tradeable" : "NOT CREATED");
  console.log("=".repeat(60));
}

main().then(()=>process.exit(0)).catch(e=>{console.error("❌",e.message||e);process.exit(1)}); 