const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("🚀 Starting MeetingAuction deployment to Avalanche...\n");

  // Get the deployer account
  const [deployer] = await hre.ethers.getSigners();
  
  console.log("👤 Deploying contracts with account:", deployer.address);
  console.log("💰 Account balance:", (await deployer.getBalance()).toString(), "wei");
  console.log("🌐 Network:", hre.network.name);
  console.log("🔗 Chain ID:", hre.network.config.chainId);
  console.log("");

  // Deploy the MeetingAuction contract
  console.log("📦 Deploying MeetingAuction contract...");
  const MeetingAuction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const meetingAuction = await MeetingAuction.deploy();

  console.log("⏳ Waiting for deployment to be mined...");
  await meetingAuction.deployed();

  console.log("✅ MeetingAuction deployed to:", meetingAuction.address);
  console.log("📝 Deployment transaction hash:", meetingAuction.deployTransaction.hash);
  
  // Wait for a few block confirmations
  console.log("⏳ Waiting for confirmations...");
  await meetingAuction.deployTransaction.wait(5);
  console.log("✅ Deployment confirmed!\n");

  // Deploy CreatorTokenFactory and set it
  console.log("🏭 Deploying CreatorTokenFactory...");
  const Factory = await hre.ethers.getContractFactory("contracts/CreatorTokenFactory.sol:CreatorTokenFactory");
  const factory = await Factory.deploy();
  await factory.deployed();
  console.log("✅ CreatorTokenFactory deployed to:", factory.address);

  console.log("🔧 Setting factory on MeetingAuction...");
  const setTx = await meetingAuction.setCreatorTokenFactory(factory.address);
  await setTx.wait();
  console.log("✅ Factory set");

  console.log("🔐 Authorizing MeetingAuction as factory minter...");
  const authTx = await factory.setAuthorizedMinter(meetingAuction.address);
  await authTx.wait();
  console.log("✅ Authorized minter set");

  // Deploy Pool Manager and wire it
  console.log("🏊 Deploying CreatorPoolManager...");
  const PoolMgr = await hre.ethers.getContractFactory("contracts/CreatorPoolManager.sol:CreatorPoolManager");
  const poolMgr = await PoolMgr.deploy();
  await poolMgr.deployed();
  console.log("✅ CreatorPoolManager deployed to:", poolMgr.address);

  console.log("🔧 Setting pool manager on MeetingAuction and setting auctionContract on pool manager...");
  const setPmTx = await meetingAuction.setPoolManager(poolMgr.address);
  await setPmTx.wait();
  const setAuctionTx = await poolMgr.setAuctionContract(meetingAuction.address);
  await setAuctionTx.wait();
  console.log("✅ Pool manager wired");

  // Verify contract state
  console.log("🔍 Verifying contract state...");
  const platformFee = await meetingAuction.platformFee();
  const auctionCounter = await meetingAuction.auctionCounter();
  const owner = await meetingAuction.owner();
  const factoryAddr = await meetingAuction.creatorTokenFactory();
  const poolManagerAddr = await meetingAuction.poolManager();
  
  console.log("   Platform Fee:", platformFee.toString(), "basis points (2.5%)");
  console.log("   Auction Counter:", auctionCounter.toString());
  console.log("   Contract Owner:", owner);
  console.log("   CreatorTokenFactory:", factoryAddr);
  console.log("   CreatorPoolManager:", poolManagerAddr);
  console.log("   ✅ Contract state verified!\n");

  // Save deployment info
  const deploymentInfo = {
    address: meetingAuction.address,
    network: hre.network.name,
    chainId: hre.network.config.chainId,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    transactionHash: meetingAuction.deployTransaction.hash,
    platformFee: platformFee.toString(),
    contractName: "MeetingAuction",
    creatorTokenFactory: factory.address,
    creatorPoolManager: poolMgr.address
  };
  
  const fileName = `deployment-${hre.network.name}.json`;
  fs.writeFileSync(fileName, JSON.stringify(deploymentInfo, null, 2));
  console.log(`📄 Deployment info saved to: ${fileName}`);
  
  // Network-specific information
  if (hre.network.name === "avalanche") {
    console.log("\n🔗 Avalanche Mainnet Links:");
    console.log(`   Contract: https://snowtrace.io/address/${meetingAuction.address}`);
    console.log(`   Transaction: https://snowtrace.io/tx/${meetingAuction.deployTransaction.hash}`);
  } else if (hre.network.name === "fuji") {
    console.log("\n🔗 Avalanche Fuji Testnet Links:");
    console.log(`   Contract: https://testnet.snowtrace.io/address/${meetingAuction.address}`);
    console.log(`   Transaction: https://testnet.snowtrace.io/tx/${meetingAuction.deployTransaction.hash}`);
  }
  
  console.log("\n🎉 Deployment completed successfully!");
  console.log("📋 Next steps:");
  console.log("   1. Verify contracts on Snowtrace (if needed)");
  console.log("   2. Test mintCreatorTokens (ERC20)");
  console.log("   3. Integrate with frontend/backend");
  console.log("   4. Set up monitoring and alerts");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });

