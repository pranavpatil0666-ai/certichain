# CertiChain

Ethereum-based certificate verification dApp built with Solidity, Hardhat, Ethers.js, and MetaMask.

## Files

- `contracts/InstitutionRegistry.sol`: admin registry for authorized institution wallets
- `contracts/CertificateRegistry.sol`: stores certificate SHA-256 hashes, issuer address, timestamp, and revocation status
- `test/`: unit tests for both contracts
- `scripts/deploy.js`: deploys the contracts and writes addresses to `deployments/` and `frontend/js/deployed.json`
- `frontend/`: static web UI (`index.html`, `issue.html`, `verify.html`, `dashboard.html`)

## Commands

Install packages:

```bash
npm install
```

Compile and test:

```bash
npx hardhat compile
npx hardhat test
```

Run a local node and deploy locally:

```bash
npx hardhat node
npx hardhat run scripts/deploy.js --network localhost
```

Deploy to Sepolia:

1. Copy `.env.example` to `.env` and fill in `SEPOLIA_RPC_URL` and `PRIVATE_KEY` (use a test wallet only).
2. Run:

```bash
npm run deploy:sepolia
```

Run the frontend:

```bash
npm start
```

Open `http://localhost:3000` in a browser with MetaMask installed.

## Notes

- Student names, grades, and certificate files are not stored on-chain. Only the `bytes32` certificate ID, SHA-256 hash, issuer address, timestamp, and revocation flag are saved.
- A valid result means the uploaded file matches the hash registered by the issuing wallet and has not been revoked.
