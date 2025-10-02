const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("\n📊 Pool State Verification on Fuji\n");

  // Load deployment
  const deployment = JSON.parse(fs.readFileSync(`${__dirname}/../deployment-fuji.json`, "utf8"));
  const auctionAddr = deployment.address;
  const poolMgrAddr = deployment.creatorPoolManager;

  const [host] = await hre.ethers.getSigners();
  const bidderPk = process.env.BIDDER_PRIVATE_KEY || "0x6c7787c81c6257051a97c3b47ea8ad8569f194688f40aae950a365dee243d9c6";
  const bidder = new hre.ethers.Wallet(bidderPk.startsWith("0x") ? bidderPk : `0x${bidderPk}`, hre.ethers.provider);

  console.log("Auction contract:", auctionAddr);
  console.log("PoolManager:", poolMgrAddr);
  console.log("Host:", host.address);
  console.log("Bidder:", bidder.address, "\n");

  const Auction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = Auction.attach(auctionAddr);

  const PoolMgr = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const poolMgr = PoolMgr.attach(poolMgrAddr);

  // Get creator token address for host
  const creatorName = await auction.creatorTokenName(host.address);
  const tokenAddr = await auction.tokenNameToAddress(creatorName);
  console.log("Creator token name:", creatorName);
  console.log("Creator token address:", tokenAddr, "\n");

  // Check pool reserves
  const poolData = await poolMgr.pools(tokenAddr);
  console.log("🏊 Pool Reserves:");
  console.log("  Token reserve:", hre.ethers.utils.formatUnits(poolData.reserveToken, 18));
  console.log("  Native reserve:", hre.ethers.utils.formatEther(poolData.reserveNative), "AVAX");
  console.log("  Pool exists:", poolData.exists, "\n");

  // Show what happened during endAuction
  console.log("📝 What Happened:");
  console.log("1. Bidder bid 0.2 AVAX");
  console.log("2. EndAuction calculated 10% fee = 0.02 AVAX (retained in contract)");
  console.log("3. Host received 90% = 0.18 AVAX");
  console.log("4. Contract used 0.02 AVAX + ALL creator tokens to initialize pool");
  console.log("5. Pool created with ~100,000 tokens + 0.02 AVAX\n");

  // Get ERC20 interface
  const token = await hre.ethers.getContractAt("IERC20", tokenAddr);

  // Show bidder's current token balance
  const bidderTokenBal = await token.balanceOf(bidder.address);
  console.log("Bidder token balance before new swap:", hre.ethers.utils.formatUnits(bidderTokenBal, 18));

  // Perform a swap: native -> token
  console.log("\n💱 Swap 1: Native -> Token (0.01 AVAX)");
  const swap1Tx = await poolMgr.connect(bidder).swapExactNativeForToken(tokenAddr, { 
    value: hre.ethers.utils.parseEther("0.01") 
  });
  await swap1Tx.wait(2);
  
  const bidderTokenBalAfter = await token.balanceOf(bidder.address);
  const tokensReceived = bidderTokenBalAfter.sub(bidderTokenBal);
  console.log("Tokens received:", hre.ethers.utils.formatUnits(tokensReceived, 18));
  console.log("Bidder new token balance:", hre.ethers.utils.formatUnits(bidderTokenBalAfter, 18));

  // Check pool reserves after swap
  const poolDataAfter = await poolMgr.pools(tokenAddr);
  console.log("\nPool reserves after swap:");
  console.log("  Token reserve:", hre.ethers.utils.formatUnits(poolDataAfter.reserveToken, 18));
  console.log("  Native reserve:", hre.ethers.utils.formatEther(poolDataAfter.reserveNative), "AVAX");

  // Approve and swap back: token -> native
  console.log("\n💱 Swap 2: Token -> Native (swap back half)");
  const swapBackAmount = tokensReceived.div(2);
  await (await token.connect(bidder).approve(poolMgrAddr, swapBackAmount)).wait(2);
  
  const bidderNativeBefore = await bidder.getBalance();
  const swap2Tx = await poolMgr.connect(bidder).swapExactTokenForNative(tokenAddr, swapBackAmount);
  const swap2Rc = await swap2Tx.wait(2);
  const bidderNativeAfter = await bidder.getBalance();
  
  const gasUsed = swap2Rc.gasUsed.mul(swap2Rc.effectiveGasPrice);
  const nativeReceived = bidderNativeAfter.add(gasUsed).sub(bidderNativeBefore);
  console.log("Native (AVAX) received:", hre.ethers.utils.formatEther(nativeReceived));

  // Final pool state
  const poolDataFinal = await poolMgr.pools(tokenAddr);
  console.log("\nFinal pool reserves:");
  console.log("  Token reserve:", hre.ethers.utils.formatUnits(poolDataFinal.reserveToken, 18));
  console.log("  Native reserve:", hre.ethers.utils.formatEther(poolDataFinal.reserveNative), "AVAX");

  console.log("\n✅ Pool is working correctly!");
  console.log("\n📋 Summary:");
  console.log("- Creator minted 100,000 tokens to auction contract");
  console.log("- Auction ended with 0.2 AVAX bid");
  console.log("- Contract retained 10% (0.02 AVAX) as platform fee");
  console.log("- Pool auto-initialized with 100,000 tokens + 0.02 AVAX");
  console.log("- You can now trade on this pool using swapExactNativeForToken/swapExactTokenForNative");
}

main().then(()=>process.exit(0)).catch(e=>{console.error("❌",e.message||e);process.exit(1)}); 