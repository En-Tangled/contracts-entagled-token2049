# MeetingAuction Smart Contracts

Decentralized auction platform for meeting time slots with NFT-based access control.

## Deployed Contracts (Arbitrum Sepolia)

- **MeetingAuction**: `0x1Cd06DCFFAda902F6985B0aa5d933901661CCEa5`
- **CreatorTokenFactory**: `0x282379Dc922dF10Fc6BFde1d1896fccAea088BD7`
- **CreatorPoolManager**: `0xDC9464074f0C1e8955B0a29c098c4abad06f9025`

**Network**: Arbitrum Sepolia (Chain ID: 421614)  
**RPC**: https://arb-sepolia.g.alchemy.com/v2/wJ4MOyRL_MQ9a3jJiFVpBGrfZf9jmVKL

## Features

- Create time-slot auctions with reserve prices
- Place and increase bids
- Anti-snipe protection (automatic extension)
- NFT minting for auction winners
- Creator token integration
- Liquidity pool management
- Dashboard views for hosts and bidders

## Setup

```bash
npm install
```

## Compile

```bash
npx hardhat compile
```

## Deploy

```bash
npx hardhat run scripts/deploy-arbitrum-sepolia.js --network arbitrumSepolia
```

## Test

```bash
# Complete flow test (create auction, place bids, check status)
npx hardhat run scripts/test-complete-flow-fixed.js --network arbitrumSepolia

# End auction test (after auction duration expires)
npx hardhat run scripts/end-auction-test.js --network arbitrumSepolia
```

## Important Notes

### Arbitrum Block Numbers

Arbitrum uses L2 block numbers which are different from L1 block numbers:
- **L1 block number** (from provider): ~218M+ blocks
- **L2 block number** (in contracts): ~9.7M blocks
- L2 blocks are produced every ~0.25 seconds

The contract correctly uses L2 block numbers for auction timing.

## Configuration

Update `.env` file:
```
PRIVATE_KEY=your_private_key_here
BIDDER_PRIVATE_KEY=your_bidder_private_key_here
```

## Contract Details

### Key Constants
- `MIN_BID_INCREMENT`: 0.01 ETH
- `ANTI_SNIPE_BLOCKS`: 50 blocks
- `EXTENSION_BLOCKS`: 25 blocks
- `MAX_AUCTIONS_PER_TWITTER`: 3
- `PLATFORM_FEE`: 10% (1000 basis points)

### Main Functions
- `createAuction()`: Create a new auction
- `placeBid()`: Place or increase a bid
- `endAuction()`: End auction and distribute funds
- `getAuction()`: Get auction details
- `getUserBidStatus()`: Get user's bid status

## Links

- [Arbiscan Contract](https://sepolia.arbiscan.io/address/0x1Cd06DCFFAda902F6985B0aa5d933901661CCEa5)
- [Arbitrum Sepolia Faucet](https://faucet.quicknode.com/arbitrum/sepolia)
