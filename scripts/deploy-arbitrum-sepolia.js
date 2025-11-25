const hre = require("hardhat");
const fs = require("fs");

async function main() {
  console.log("🚀 Deploying to Arbitrum Sepolia...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString());

  // Deploy CreatorTokenFactory
  console.log("\n📦 Deploying CreatorTokenFactory...");
  const CreatorTokenFactory = await hre.ethers.getContractFactory("CreatorTokenFactory");
  const factory = await CreatorTokenFactory.deploy();
  await factory.deployed();
  console.log("✅ CreatorTokenFactory deployed to:", factory.address);

  // Deploy CreatorPoolManager
  console.log("\n📦 Deploying CreatorPoolManager...");
  const CreatorPoolManager = await hre.ethers.getContractFactory("CreatorPoolManager");
  const poolManager = await CreatorPoolManager.deploy();
  await poolManager.deployed();
  console.log("✅ CreatorPoolManager deployed to:", poolManager.address);

  // Deploy MeetingAuction
  console.log("\n📦 Deploying MeetingAuction...");
  const MeetingAuction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const auction = await MeetingAuction.deploy();
  await auction.deployed();
  console.log("✅ MeetingAuction deployed to:", auction.address);

  // Set factory and pool manager
  console.log("\n⚙️  Configuring MeetingAuction...");
  const tx1 = await auction.setCreatorTokenFactory(factory.address);
  await tx1.wait();
  console.log("✅ CreatorTokenFactory set");

  const tx2 = await auction.setPoolManager(poolManager.address);
  await tx2.wait();
  console.log("✅ PoolManager set");

  // Save deployment info
  const deploymentInfo = {
    network: "arbitrumSepolia",
    chainId: 421614,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      MeetingAuction: auction.address,
      CreatorTokenFactory: factory.address,
      CreatorPoolManager: poolManager.address
    }
  };

  fs.writeFileSync(
    "deployment-arbitrum-sepolia.json",
    JSON.stringify(deploymentInfo, null, 2)
  );

  console.log("\n✅ Deployment complete!");
  console.log("\n📄 Deployment info saved to deployment-arbitrum-sepolia.json");
  console.log("\n📋 Contract Addresses:");
  console.log("   MeetingAuction:", auction.address);
  console.log("   CreatorTokenFactory:", factory.address);
  console.log("   CreatorPoolManager:", poolManager.address);
  console.log("\n🔗 Network: Arbitrum Sepolia");
  console.log("🔗 RPC: https://arb-sepolia.g.alchemy.com/v2/wJ4MOyRL_MQ9a3jJiFVpBGrfZf9jmVKL");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
