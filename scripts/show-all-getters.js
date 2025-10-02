const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("\n📚 All Available Getters - No Frontend Storage Needed!\n");

  const deployment = JSON.parse(fs.readFileSync(`${__dirname}/../deployment-fuji.json`, "utf8"));
  const auctionAddr = deployment.address;
  const poolMgrAddr = deployment.creatorPoolManager;

  const [host] = await hre.ethers.getSigners();
  const creatorAddress = host.address;

  console.log("Testing getters for creator:", creatorAddress, "\n");

  const Auction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = Auction.attach(auctionAddr);

  const PoolMgr = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const poolMgr = PoolMgr.attach(poolMgrAddr);

  console.log("═".repeat(70));
  console.log("1️⃣  GET CREATOR'S TOKEN INFO");
  console.log("═".repeat(70));

  // Get creator's token name (returns empty string if not set)
  const tokenName = await auction.creatorTokenName(creatorAddress);
  console.log("📝 Function: creatorTokenName(address)");
  console.log("   Input:", creatorAddress);
  console.log("   Output:", tokenName || "(not set)");
  console.log();

  if (tokenName) {
    // Get token address from name
    const tokenAddress = await auction.tokenNameToAddress(tokenName);
    console.log("📍 Function: tokenNameToAddress(string)");
    console.log("   Input:", tokenName);
    console.log("   Output:", tokenAddress);
    console.log();

    // Alternative: Get token address directly from creator
    const tokenAddressDirect = await auction.creatorTokenAddress(creatorAddress);
    console.log("📍 Function: creatorTokenAddress(address)");
    console.log("   Input:", creatorAddress);
    console.log("   Output:", tokenAddressDirect);
    console.log();

    // Get how many tokens still in auction contract
    const tokensInContract = await auction.creatorTokenBalances(tokenName);
    console.log("💰 Function: creatorTokenBalances(string)");
    console.log("   Input:", tokenName);
    console.log("   Output:", hre.ethers.utils.formatUnits(tokensInContract, 18), "tokens");
    console.log();

    console.log("═".repeat(70));
    console.log("2️⃣  CHECK POOL STATUS");
    console.log("═".repeat(70));

    // Check if pool exists
    const poolExists = await poolMgr.poolExists(tokenAddress);
    console.log("🏊 Function: poolExists(address)");
    console.log("   Input:", tokenAddress);
    console.log("   Output:", poolExists);
    console.log();

    if (poolExists) {
      // Get pool reserves
      const pool = await poolMgr.pools(tokenAddress);
      console.log("📊 Function: pools(address)");
      console.log("   Input:", tokenAddress);
      console.log("   Output:");
      console.log("     - exists:", pool.exists);
      console.log("     - token:", pool.token);
      console.log("     - reserveToken:", hre.ethers.utils.formatUnits(pool.reserveToken, 18));
      console.log("     - reserveNative:", hre.ethers.utils.formatEther(pool.reserveNative), "AVAX");
      console.log();

      // Calculate price
      const price = parseFloat(hre.ethers.utils.formatEther(pool.reserveNative)) / 
                    parseFloat(hre.ethers.utils.formatUnits(pool.reserveToken, 18));
      console.log("💵 Calculated Price: 1 token =", price.toFixed(10), "AVAX");
      console.log();
    }

    console.log("═".repeat(70));
    console.log("3️⃣  GET TOKEN INFO (ERC-20)");
    console.log("═".repeat(70));

    const token = await hre.ethers.getContractAt("IERC20", tokenAddress);

    // Total supply
    const totalSupply = await token.totalSupply();
    console.log("📈 Function: totalSupply()");
    console.log("   Output:", hre.ethers.utils.formatUnits(totalSupply, 18), "tokens");
    console.log();

    // User balance
    const userBalance = await token.balanceOf(creatorAddress);
    console.log("👤 Function: balanceOf(address)");
    console.log("   Input:", creatorAddress);
    console.log("   Output:", hre.ethers.utils.formatUnits(userBalance, 18), "tokens");
    console.log();

    // Pool manager balance
    const poolMgrBalance = await token.balanceOf(poolMgrAddr);
    console.log("🏊 Function: balanceOf(address) - Pool Manager");
    console.log("   Input:", poolMgrAddr);
    console.log("   Output:", hre.ethers.utils.formatUnits(poolMgrBalance, 18), "tokens");
    console.log();
  }

  console.log("═".repeat(70));
  console.log("4️⃣  CHECK AUCTION STATUS");
  console.log("═".repeat(70));

  // Check if creator can create more auctions
  const twitterId = "creator_twitter"; // You'd get this from your backend
  const canCreate = await auction.canCreateAuction(twitterId);
  console.log("✅ Function: canCreateAuction(string)");
  console.log("   Input:", twitterId);
  console.log("   Output:", canCreate);
  console.log();

  // Get auction counter
  const auctionCounter = await auction.auctionCounter();
  console.log("🔢 Function: auctionCounter()");
  console.log("   Output:", auctionCounter.toString(), "total auctions");
  console.log();

  console.log("═".repeat(70));
  console.log("📋 FRONTEND INTEGRATION SUMMARY");
  console.log("═".repeat(70));
  console.log();
  console.log("For ANY creator address, you can get everything:");
  console.log();
  console.log("1. Token Name:");
  console.log("   tokenName = await auction.creatorTokenName(creatorAddress)");
  console.log();
  console.log("2. Token Address:");
  console.log("   tokenAddr = await auction.creatorTokenAddress(creatorAddress)");
  console.log("   // OR");
  console.log("   tokenAddr = await auction.tokenNameToAddress(tokenName)");
  console.log();
  console.log("3. Pool Exists:");
  console.log("   poolExists = await poolManager.poolExists(tokenAddr)");
  console.log();
  console.log("4. Pool Reserves (if exists):");
  console.log("   pool = await poolManager.pools(tokenAddr)");
  console.log("   // pool.reserveToken, pool.reserveNative");
  console.log();
  console.log("5. Has Creator Set Up Tokens:");
  console.log("   tokenName = await auction.creatorTokenName(address)");
  console.log("   isSetup = tokenName.length > 0");
  console.log();
  console.log("6. Check if first auction ended (pool created):");
  console.log("   tokenAddr = await auction.creatorTokenAddress(creator)");
  console.log("   poolExists = await poolManager.poolExists(tokenAddr)");
  console.log("   firstAuctionEnded = poolExists");
  console.log();
  console.log("✅ NO DATABASE STORAGE NEEDED!");
  console.log();
}

main().then(()=>process.exit(0)).catch(e=>{console.error("❌",e.message||e);process.exit(1)}); 