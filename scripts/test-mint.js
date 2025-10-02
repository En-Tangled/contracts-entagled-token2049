const hre = require("hardhat");

async function main() {
  console.log("\n🚀 Simple Mint Test (Local Hardhat)\n");

  const [deployer, user] = await hre.ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("User    :", user.address);

  // Deploy contract
  console.log("\n📦 Deploying MeetingAuction...");
  const Factory = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const contract = await Factory.deploy();
  await contract.deployed();
  console.log("✅ Deployed at:", contract.address);

  // Any user can mint with custom name and amount
  const tokenName = "my_simple_token";
  const amount = 4242;

  console.log("\n🪙 Minting tokens...", { tokenName, amount });
  const tx = await contract.connect(user).mintCreatorTokens(tokenName, amount);
  const rc = await tx.wait();

  const evt = rc.events.find(e => e.event === "CreatorTokensMinted");
  if (!evt) throw new Error("CreatorTokensMinted event not found");
  const tokenAddress = evt.args.tokenAddress;
  console.log("✅ Event:", {
    tokenName: evt.args.tokenName,
    minter: evt.args.minter,
    amount: evt.args.amount.toString(),
    tokenAddress
  });
  if (!tokenAddress || tokenAddress === hre.ethers.constants.AddressZero) throw new Error("Invalid token address");

  // Balance on mapping
  const balance = await contract.creatorTokenBalances(tokenName);
  if (!balance.eq(amount)) throw new Error("Balance mismatch after mint");
  console.log("✅ Balance correct:", balance.toString());

  // Verify creator -> name mapping
  const recordedName = await contract.creatorTokenName(user.address);
  if (recordedName !== tokenName) throw new Error("creatorTokenName not recorded correctly");
  console.log("✅ Creator name mapping set:", recordedName);

  // Verify ERC20 balance held by contract
  const erc20 = await hre.ethers.getContractAt("ERC20PresetMinterPauser", tokenAddress);
  const onChainBal = await erc20.balanceOf(contract.address);
  if (!onChainBal.eq(amount)) throw new Error("ERC20 on-chain balance mismatch");
  console.log("✅ ERC20 balance held by contract:", onChainBal.toString());

  // Mint more to verify accumulation and name consistency
  const more = 58;
  console.log("\n➕ Minting more...", { tokenName, more });
  const tx2 = await contract.connect(user).mintCreatorTokens(tokenName, more);
  await tx2.wait();
  const balance2 = await contract.creatorTokenBalances(tokenName);
  if (!balance2.eq(amount + more)) throw new Error("Accumulated balance mismatch");
  const onChainBal2 = await erc20.balanceOf(contract.address);
  if (!onChainBal2.eq(amount + more)) throw new Error("ERC20 accumulated balance mismatch");
  console.log("✅ Accumulated balances correct:", balance2.toString(), onChainBal2.toString());

  // Attempt with mismatched name (should revert)
  console.log("\n⛔ Mint with different name (should revert)...");
  let reverted = false;
  try {
    await (await contract.connect(user).mintCreatorTokens("other_name", 1)).wait();
  } catch (e) {
    reverted = true;
    console.log("✅ Reverted as expected:", (e.message || "").split("\n")[0]);
  }
  if (!reverted) throw new Error("Expected revert for mismatched creator name");

  console.log("\n🎉 Simple mint test passed!");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Test failed:", err);
    process.exit(1);
  }); 