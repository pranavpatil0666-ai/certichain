import fs from "node:fs";
import path from "node:path";
import { network } from "hardhat";

async function main() {
  const connection = await network.getOrCreate();
  const { ethers, networkName } = connection;
  const [deployer] = await ethers.getSigners();
  const networkInfo = await ethers.provider.getNetwork();

  console.log("Deploying CertiChain contracts...");
  console.log("Network:", networkName, `(chainId: ${networkInfo.chainId})`);
  console.log("Deployer:", deployer.address);

  const existingInstAddr = process.env.EXISTING_INSTITUTION_REGISTRY?.trim();
  let institutionRegistry;
  let institutionRegistryAddress;
  let instDeployTx = null;

  if (existingInstAddr) {
    institutionRegistryAddress = existingInstAddr;
    institutionRegistry = await ethers.getContractAt("InstitutionRegistry", existingInstAddr);
    console.log("Using existing InstitutionRegistry:", institutionRegistryAddress);
  } else {
    const InstitutionRegistry = await ethers.getContractFactory("InstitutionRegistry");
    institutionRegistry = await InstitutionRegistry.deploy();
    await institutionRegistry.waitForDeployment();
    institutionRegistryAddress = await institutionRegistry.getAddress();
    instDeployTx = institutionRegistry.deploymentTransaction();

    console.log("InstitutionRegistry deployed to:", institutionRegistryAddress);
    if (instDeployTx) {
      console.log("  tx hash:", instDeployTx.hash);
    }
  }

  const CertificateRegistry = await ethers.getContractFactory("CertificateRegistry");
  const certificateRegistry = await CertificateRegistry.deploy(institutionRegistryAddress);
  await certificateRegistry.waitForDeployment();
  const certificateRegistryAddress = await certificateRegistry.getAddress();
  const certDeployTx = certificateRegistry.deploymentTransaction();

  console.log("CertificateRegistry deployed to:", certificateRegistryAddress);
  if (certDeployTx) {
    console.log("  tx hash:", certDeployTx.hash);
  }

  // Optional: authorize an initial institution address if not already authorized
  const initialInstitution = process.env.INITIAL_INSTITUTION_ADDRESS?.trim();
  if (initialInstitution) {
    const alreadyAuthorized = await institutionRegistry.isAuthorizedInstitution(initialInstitution);
    if (alreadyAuthorized) {
      console.log("Initial institution already authorized:", initialInstitution);
    } else {
      console.log("Authorizing initial institution:", initialInstitution);
      const authTx = await institutionRegistry.authorizeInstitution(initialInstitution);
      await authTx.wait();
      console.log("  authorized in tx:", authTx.hash);
    }
  }

  const deploymentRecord = {
    network: networkName,
    chainId: Number(networkInfo.chainId),
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      InstitutionRegistry: {
        address: institutionRegistryAddress,
        txHash: instDeployTx ? instDeployTx.hash : null,
      },
      CertificateRegistry: {
        address: certificateRegistryAddress,
        txHash: certDeployTx ? certDeployTx.hash : null,
      },
    },
  };

  const deploymentsDir = path.resolve("deployments");
  fs.mkdirSync(deploymentsDir, { recursive: true });
  const recordPath = path.join(deploymentsDir, `${networkName}.json`);
  fs.writeFileSync(recordPath, JSON.stringify(deploymentRecord, null, 2) + "\n");
  console.log("Saved deployment record to:", recordPath);

  // Also sync non-secret addresses to frontend/js/deployed.json for automatic UI pickup
  const frontendDeployedPath = path.resolve("frontend", "js", "deployed.json");
  fs.mkdirSync(path.dirname(frontendDeployedPath), { recursive: true });
  fs.writeFileSync(
    frontendDeployedPath,
    JSON.stringify(
      {
        chainId: Number(networkInfo.chainId),
        networkName,
        institutionRegistryAddress,
        certificateRegistryAddress,
      },
      null,
      2,
    ) + "\n",
  );
  console.log("Updated frontend deployment config:", frontendDeployedPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
