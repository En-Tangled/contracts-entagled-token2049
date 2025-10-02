const hre = require("hardhat");

async function main() {
  console.log("\n🚀 Creator Tokens Mint Flow Test (Local Hardhat)\n");

  const [deployer, other] = await hre.ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Other   :", other.address);

  // Deploy fresh contract locally
  console.log("\n📦 Deploying MeetingAuction...");
  const MeetingAuction = await hre.ethers.getContractFactory("contracts/MeetingAuction.sol:MeetingAuction");
  const contract = await MeetingAuction.deploy();
  await contract.deployed();
  console.log("✅ Deployed at:", contract.address);

  // Create a new auction with deployer as host
  console.log("\n🧪 Creating auction...");
  const durationBlocks = 100;
  const reserve = hre.ethers.utils.parseEther("0.1");
  const twitterId = "creator_handle_test";

  const txCreate = await contract.createAuction(
    deployer.address,
    twitterId,
    durationBlocks,
    reserve,
    "QmMetadata",
    30,
    "Host Name",
    "Event Name",
    Math.floor(Date.now() / 1000) + 1800,
    Math.floor(Date.now() / 1000) + 1800,
    Math.floor(Date.now() / 1000) + 3600,
    "https://example.com/pic.jpg"
  );
  const rcCreate = await txCreate.wait();
  const createdEvt = rcCreate.events.find(e => e.event === "AuctionCreated");
  const auctionId = createdEvt.args.auctionId.toString();
  console.log("✅ Auction created with ID:", auctionId);

  // Place a valid bid from other user so auction has a highest bidder
  console.log("\n💸 Placing a bid (other signer)...");
  const bidTx = await contract.connect(other).placeBid(auctionId, { value: hre.ethers.utils.parseEther("0.2") });
  await bidTx.wait();
  console.log("✅ Bid placed by:", other.address);

  // Try minting before auction end (should revert)
  console.log("\n⛔ Attempt mint before end (should revert)...");
  let revertedBeforeEnd = false;
  try {
    await (await contract.mintCreatorTokens(auctionId, 1000)).wait();
  } catch (e) {
    revertedBeforeEnd = true;
    console.log("✅ Reverted as expected:", e.message.split("\n")[0]);
  }
  if (!revertedBeforeEnd) throw new Error("Expected revert before auction end");

  // Fast-forward blocks to end the auction
  console.log("\n⏩ Advancing blocks to end the auction...");
  for (let i = 0; i < durationBlocks + 1; i++) {
    await hre.network.provider.send("evm_mine");
  }

  // End auction
  console.log("\n🏁 Ending auction...");
  const endTx = await contract.endAuction(auctionId);
  await endTx.wait();
  console.log("✅ Auction ended");

  // Mint creator tokens by host
  console.log("\n🪙 Minting creator tokens (host)...");
  const mintAmount = 1000;
  const mintTx = await contract.mintCreatorTokens(auctionId, mintAmount);
  const mintRc = await mintTx.wait();
  const mintEvt = mintRc.events.find(e => e.event === "CreatorTokensMinted");
  console.log("✅ Mint event:", {
    auctionId: mintEvt.args.auctionId.toString(),
    twitterId: mintEvt.args.twitterId,
    amount: mintEvt.args.amount.toString()
  });

  const storedBalance = await contract.creatorTokenBalances(twitterId);
  if (!storedBalance.eq(mintAmount)) throw new Error("Creator token balance mismatch");
  console.log("✅ Stored balance correct:", storedBalance.toString());

  const mintedFlag = await contract.creatorTokensMinted(auctionId);
  if (!mintedFlag) throw new Error("creatorTokensMinted flag not set");
  console.log("✅ One-time mint flag set");

  // Mint again (should revert)
  console.log("\n⛔ Attempt second mint (should revert)...");
  let revertedSecondMint = false;
  try {
    await (await contract.mintCreatorTokens(auctionId, 1)).wait();
  } catch (e) {
    revertedSecondMint = true;
    console.log("✅ Reverted as expected:", e.message.split("\n")[0]);
  }
  if (!revertedSecondMint) throw new Error("Expected revert on second mint");

  // Mint from non-host (should revert)
  console.log("\n⛔ Attempt mint from non-host (should revert)...");
  let revertedNonHost = false;
  try {
    await (await contract.connect(other).mintCreatorTokens(auctionId, 10)).wait();
  } catch (e) {
    revertedNonHost = true;
    console.log("✅ Reverted as expected:", e.message.split("\n")[0]);
  }
  if (!revertedNonHost) throw new Error("Expected revert from non-host");

  console.log("\n🎉 All creator token tests passed!");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Test failed:", err);
    process.exit(1);
  }); 