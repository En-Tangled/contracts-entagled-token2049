const hre = require("hardhat");
const fs = require("fs");

// Usage:
//   export FUJI_URL=...
//   export PRIVATE_KEY=<host_deployer_pk>
//   export BIDDER_PRIVATE_KEY=0x6c7787c81c6257051a97c3b47ea8ad8569f194688f40aae950a365dee243d9c6
//   export TOKEN_NAME=pratik
//   npx hardhat run scripts/e2e-fuji-pool.js --network fuji

async function waitForBlock(target) {
  const provider = hre.ethers.provider;
  while (true) {
    const bn = await provider.getBlockNumber();
    if (bn >= target) break;
    await new Promise(r => setTimeout(r, 4000));
  }
}

async function main() {
  const tokenName = process.env.TOKEN_NAME || "creator_token";
  const bidderPk = process.env.BIDDER_PRIVATE_KEY;
  if (!bidderPk) throw new Error("BIDDER_PRIVATE_KEY not set");

  // Load deployment
  const deploymentPath = `${__dirname}/../deployment-fuji.json`;
  if (!fs.existsSync(deploymentPath)) throw new Error("deployment-fuji.json not found. Deploy first.");
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const auctionAddr = deployment.address;
  const factoryAddr = deployment.creatorTokenFactory;
  const poolMgrAddr = deployment.creatorPoolManager;
  if (!auctionAddr || !factoryAddr || !poolMgrAddr) throw new Error("Missing addresses in deployment-fuji.json");

  console.log("\n🚀 Fuji E2E: Auction -> Pool -> Swap");
  console.log("Auction:", auctionAddr);
  console.log("Factory:", factoryAddr);
  console.log("PoolMgr:", poolMgrAddr);

  const [hostSigner] = await hre.ethers.getSigners();
  const bidder = new hre.ethers.Wallet(bidderPk.startsWith("0x") ? bidderPk : `0x${bidderPk}`, hre.ethers.provider);
  console.log("Host:", hostSigner.address);
  console.log("Bidder:", bidder.address);

  const Auction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = Auction.attach(auctionAddr).connect(hostSigner);

  // Ensure factory and pool wired
  const currentFactory = await auction.creatorTokenFactory();
  if (currentFactory.toLowerCase() !== factoryAddr.toLowerCase()) {
    await (await auction.setCreatorTokenFactory(factoryAddr)).wait();
  }
  const currentPoolMgr = await auction.poolManager();
  if (currentPoolMgr.toLowerCase() !== poolMgrAddr.toLowerCase()) {
    await (await auction.setPoolManager(poolMgrAddr)).wait();
  }

  // Mint creator tokens to auction contract
  const mintAmount = hre.ethers.utils.parseUnits("100000", 18);
  const txMint = await auction.mintCreatorTokens(tokenName, mintAmount);
  await txMint.wait(2);
  const tokAddr = await auction.tokenNameToAddress(tokenName);
  console.log("Token:", tokAddr);

  // Create auction (duration > ANTI_SNIPE_BLOCKS)
  const duration = 60; // ~60 blocks to reduce wait, must be > 50
  const reserve = hre.ethers.utils.parseEther("0.05");
  const now = Math.floor(Date.now() / 1000);
  const txCreate = await auction.createAuction(
    hostSigner.address,
    "creator_twitter",
    duration,
    reserve,
    "QmMeta",
    30,
    "Host",
    "Event",
    now + 1800,
    now + 1800,
    now + 3600,
    "https://example.com/pic.jpg"
  );
  const rcCreate = await txCreate.wait(2);
  const ev = rcCreate.events.find(e => e.event === "AuctionCreated");
  const auctionId = ev.args.auctionId.toString();
  console.log("AuctionId:", auctionId);

  // Bid from bidder
  const auctionAsBidder = auction.connect(bidder);
  const bidTx = await auctionAsBidder.placeBid(auctionId, { value: hre.ethers.utils.parseEther("0.2") });
  await bidTx.wait(2);
  console.log("Bid placed by:", bidder.address);

  // Wait until endBlock
  const details = await auction.auctions(auctionId);
  const targetBlock = details.endBlock.toNumber();
  console.log("Waiting to reach block:", targetBlock);
  await waitForBlock(targetBlock);

  // End auction (host)
  const endTx = await auction.endAuction(auctionId);
  await endTx.wait(2);
  console.log("Auction ended");

  // Verify pool exists
  const PoolMgr = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const poolMgr = PoolMgr.attach(poolMgrAddr).connect(hostSigner);
  const exists = await poolMgr.poolExists(tokAddr);
  console.log("Pool exists:", exists);
  if (!exists) throw new Error("Pool not created");

  // Do a small swap native->token
  const erc20 = await hre.ethers.getContractAt("IERC20", tokAddr, bidder);
  const before = await erc20.balanceOf(bidder.address);
  const swapTx = await poolMgr.connect(bidder).swapExactNativeForToken(tokAddr, { value: hre.ethers.utils.parseEther("0.01") });
  await swapTx.wait(2);
  const after = await erc20.balanceOf(bidder.address);
  console.log("Token received:", after.sub(before).toString());

  console.log("\n🎉 Fuji E2E completed successfully");
}

main().then(()=>process.exit(0)).catch(e=>{console.error("❌ Fuji E2E failed:", e.message || e);process.exit(1)}); 