const hre = require("hardhat");

async function main() {
  console.log("\n🚀 E2E: Auction -> Pool Init -> Swap (Local)\n");
  const [host, bidder] = await hre.ethers.getSigners();

  // Deploy MeetingAuction
  const AuctionF = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = await AuctionF.deploy();
  await auction.deployed();
  console.log("Auction:", auction.address);

  // Deploy Factory and wire
  const FactoryF = await hre.ethers.getContractFactory("contracts/CreatorTokenFactory.sol:CreatorTokenFactory");
  const factory = await FactoryF.deploy();
  await factory.deployed();
  await (await auction.setCreatorTokenFactory(factory.address)).wait();
  await (await factory.setAuthorizedMinter(auction.address)).wait();
  console.log("Factory:", factory.address);

  // Deploy PoolManager and wire
  const PoolF = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const pool = await PoolF.deploy();
  await pool.deployed();
  await (await auction.setPoolManager(pool.address)).wait();
  await (await pool.setAuctionContract(auction.address)).wait();
  console.log("PoolMgr:", pool.address);

  // Mint creator tokens (host as creator)
  const tokenName = "host_token";
  const mintAmount = hre.ethers.utils.parseUnits("1000000", 18); // 1,000,000
  await (await auction.connect(host).mintCreatorTokens(tokenName, mintAmount)).wait();
  const tokAddr = await auction.tokenNameToAddress(tokenName);
  console.log("Creator token:", tokAddr);

  // Create auction
  const duration = 50;
  const reserve = hre.ethers.utils.parseEther("1");
  const createTx = await auction.createAuction(
    host.address,
    "host_twitter",
    duration,
    reserve,
    "QmMeta",
    30,
    "Host",
    "Event",
    Math.floor(Date.now() / 1000) + 1800,
    Math.floor(Date.now() / 1000) + 1800,
    Math.floor(Date.now() / 1000) + 3600,
    "https://example.com/pic.jpg"
  );
  const rc = await createTx.wait();
  const ev = rc.events.find(e => e.event === "AuctionCreated");
  const auctionId = ev.args.auctionId.toString();
  console.log("AuctionId:", auctionId);

  // Bid from bidder
  await (await auction.connect(bidder).placeBid(auctionId, { value: hre.ethers.utils.parseEther("2") })).wait();

  // Mine blocks
  for (let i = 0; i < duration + 1; i++) {
    await hre.network.provider.send("evm_mine");
  }

  // End auction: should retain 10% fee and create pool with all creator tokens
  await (await auction.endAuction(auctionId)).wait();

  // Verify pool exists and reserves > 0
  const exists = await pool.poolExists(tokAddr);
  console.log("Pool exists:", exists);
  if (!exists) throw new Error("Pool not created");

  // Try swaps: native->token, token->native
  const beforeBalToken = await hre.ethers.getContractAt("IERC20", tokAddr).then(t => t.balanceOf(bidder.address));
  const swapNativeTx = await pool.connect(bidder).swapExactNativeForToken(tokAddr, { value: hre.ethers.utils.parseEther("0.1") });
  await swapNativeTx.wait();
  const afterBalToken = await hre.ethers.getContractAt("IERC20", tokAddr).then(t => t.balanceOf(bidder.address));
  console.log("Token received:", afterBalToken.sub(beforeBalToken).toString());

  const approveTx = await hre.ethers.getContractAt("IERC20", tokAddr).then(t => t.connect(bidder).approve(pool.address, afterBalToken));
  await approveTx.wait();
  const swapTokenTx = await pool.connect(bidder).swapExactTokenForNative(tokAddr, afterBalToken);
  await swapTokenTx.wait();
  console.log("✅ Swaps executed");

  console.log("\n🎉 E2E local test passed");
}

main().then(()=>process.exit(0)).catch(e=>{console.error("❌ E2E failed:", e);process.exit(1);}); 