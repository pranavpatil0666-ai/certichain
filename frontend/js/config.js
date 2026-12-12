// Contract addresses, ABIs, and chain config
(function (global) {
  const TARGET_CHAIN_ID = 11155111; // Ethereum Sepolia testnet

  const NETWORKS = {
    11155111: {
      chainId: 11155111,
      chainIdHex: "0xaa36a7",
      name: "Ethereum Sepolia",
      rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
      explorerBase: "https://sepolia.etherscan.io",
      nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
    },
    31337: {
      chainId: 31337,
      chainIdHex: "0x7a69",
      name: "Hardhat Local",
      rpcUrl: "http://127.0.0.1:8545",
      explorerBase: "",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    },
  };

  // Deployed Ethereum Sepolia contract addresses.
  const CONTRACTS = {
    institutionRegistryAddress: "0x1D23f69Fbf1d95dE7b34D54d25e2936676c1B4Db",
    certificateRegistryAddress: "0x83E1a196b2d4CABa7eb2fc8f8C9137ec948035Ca",
  };

  const INSTITUTION_REGISTRY_ABI = [
    { inputs: [], stateMutability: "nonpayable", type: "constructor" },
    {
      inputs: [{ internalType: "address", name: "institution", type: "address" }],
      name: "InstitutionAlreadyAuthorized",
      type: "error",
    },
    {
      inputs: [{ internalType: "address", name: "institution", type: "address" }],
      name: "InstitutionNotAuthorized",
      type: "error",
    },
    { inputs: [], name: "NotAdmin", type: "error" },
    { inputs: [], name: "ZeroAddress", type: "error" },
    {
      anonymous: false,
      inputs: [{ indexed: true, internalType: "address", name: "institution", type: "address" }],
      name: "InstitutionAuthorized",
      type: "event",
    },
    {
      anonymous: false,
      inputs: [{ indexed: true, internalType: "address", name: "institution", type: "address" }],
      name: "InstitutionDisabled",
      type: "event",
    },
    {
      inputs: [],
      name: "admin",
      outputs: [{ internalType: "address", name: "", type: "address" }],
      stateMutability: "view",
      type: "function",
    },
    {
      inputs: [{ internalType: "address", name: "institution", type: "address" }],
      name: "authorizeInstitution",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [{ internalType: "address", name: "institution", type: "address" }],
      name: "disableInstitution",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [{ internalType: "address", name: "institution", type: "address" }],
      name: "isAuthorizedInstitution",
      outputs: [{ internalType: "bool", name: "", type: "bool" }],
      stateMutability: "view",
      type: "function",
    },
  ];

  const CERTIFICATE_REGISTRY_ABI = [
    {
      inputs: [{ internalType: "address", name: "institutionRegistryAddress", type: "address" }],
      stateMutability: "nonpayable",
      type: "constructor",
    },
    {
      inputs: [{ internalType: "bytes32", name: "certificateId", type: "bytes32" }],
      name: "CertificateAlreadyExists",
      type: "error",
    },
    {
      inputs: [{ internalType: "bytes32", name: "certificateId", type: "bytes32" }],
      name: "CertificateAlreadyRevoked",
      type: "error",
    },
    {
      inputs: [{ internalType: "bytes32", name: "certificateId", type: "bytes32" }],
      name: "CertificateNotFound",
      type: "error",
    },
    { inputs: [], name: "InvalidCertificateId", type: "error" },
    { inputs: [], name: "InvalidDocumentHash", type: "error" },
    {
      inputs: [
        { internalType: "address", name: "caller", type: "address" },
        { internalType: "address", name: "issuer", type: "address" },
      ],
      name: "NotOriginalIssuer",
      type: "error",
    },
    {
      inputs: [{ internalType: "address", name: "caller", type: "address" }],
      name: "UnauthorizedInstitution",
      type: "error",
    },
    { inputs: [], name: "ZeroAddress", type: "error" },
    {
      anonymous: false,
      inputs: [
        { indexed: true, internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { indexed: true, internalType: "address", name: "issuer", type: "address" },
        { indexed: true, internalType: "address", name: "issuedTo", type: "address" },
        { indexed: false, internalType: "bytes32", name: "documentHash", type: "bytes32" },
        { indexed: false, internalType: "uint256", name: "issuedAt", type: "uint256" },
        { indexed: false, internalType: "string", name: "ipfsCid", type: "string" },
      ],
      name: "CertificateIssued",
      type: "event",
    },
    {
      anonymous: false,
      inputs: [
        { indexed: true, internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { indexed: true, internalType: "address", name: "issuer", type: "address" },
      ],
      name: "CertificateRevoked",
      type: "event",
    },
    {
      inputs: [{ internalType: "bytes32", name: "certificateId", type: "bytes32" }],
      name: "getCertificate",
      outputs: [
        { internalType: "bytes32", name: "documentHash", type: "bytes32" },
        { internalType: "address", name: "issuer", type: "address" },
        { internalType: "address", name: "issuedTo", type: "address" },
        { internalType: "uint256", name: "issuedAt", type: "uint256" },
        { internalType: "bool", name: "revoked", type: "bool" },
        { internalType: "bool", name: "exists", type: "bool" },
        { internalType: "string", name: "ipfsCid", type: "string" },
      ],
      stateMutability: "view",
      type: "function",
    },
    {
      inputs: [
        { internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { internalType: "bytes32", name: "suppliedHash", type: "bytes32" },
      ],
      name: "getVerificationStatus",
      outputs: [
        { internalType: "uint8", name: "status", type: "uint8" },
        { internalType: "address", name: "issuer", type: "address" },
        { internalType: "uint256", name: "issuedAt", type: "uint256" },
      ],
      stateMutability: "view",
      type: "function",
    },
    {
      inputs: [],
      name: "institutionRegistry",
      outputs: [{ internalType: "address", name: "", type: "address" }],
      stateMutability: "view",
      type: "function",
    },
    {
      inputs: [
        { internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { internalType: "bytes32", name: "documentHash", type: "bytes32" },
      ],
      name: "issueCertificate",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [
        { internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { internalType: "bytes32", name: "documentHash", type: "bytes32" },
        { internalType: "address", name: "issuedTo", type: "address" },
        { internalType: "string", name: "ipfsCid", type: "string" },
      ],
      name: "issueCertificateFor",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [
        { internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { internalType: "bytes32", name: "documentHash", type: "bytes32" },
        { internalType: "string", name: "ipfsCid", type: "string" },
      ],
      name: "issueCertificateWithIpfs",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [{ internalType: "bytes32", name: "certificateId", type: "bytes32" }],
      name: "revokeCertificate",
      outputs: [],
      stateMutability: "nonpayable",
      type: "function",
    },
    {
      inputs: [
        { internalType: "bytes32", name: "certificateId", type: "bytes32" },
        { internalType: "bytes32", name: "suppliedHash", type: "bytes32" },
      ],
      name: "verifyCertificate",
      outputs: [{ internalType: "bool", name: "", type: "bool" }],
      stateMutability: "view",
      type: "function",
    },
  ];

  const VERIFICATION_STATUS = {
    0: "NOT_FOUND",
    1: "VALID",
    2: "HASH_MISMATCH",
    3: "REVOKED",
  };

  let deployedJsonCache = null;
  let deployedJsonAttempted = false;

  async function loadDeployedJson() {
    if (deployedJsonAttempted) return deployedJsonCache;
    deployedJsonAttempted = true;
    try {
      const response = await fetch("./js/deployed.json", { cache: "no-store" });
      if (response.ok) {
        deployedJsonCache = await response.json();
      }
    } catch (_) {
      // Static file hosting without deployed.json is fine when addresses are set in config.js
    }
    return deployedJsonCache;
  }

  async function resolveContracts(activeChainId) {
    const deployed = await loadDeployedJson();
    if (
      activeChainId &&
      deployed &&
      deployed.institutionRegistryAddress &&
      deployed.certificateRegistryAddress &&
      Number(deployed.chainId) === Number(activeChainId)
    ) {
      return {
        chainId: Number(deployed.chainId),
        institutionRegistryAddress: deployed.institutionRegistryAddress,
        certificateRegistryAddress: deployed.certificateRegistryAddress,
      };
    }

    if (CONTRACTS.institutionRegistryAddress && CONTRACTS.certificateRegistryAddress) {
      return {
        chainId: TARGET_CHAIN_ID,
        institutionRegistryAddress: CONTRACTS.institutionRegistryAddress,
        certificateRegistryAddress: CONTRACTS.certificateRegistryAddress,
      };
    }

    if (
      deployed &&
      deployed.institutionRegistryAddress &&
      deployed.certificateRegistryAddress &&
      (!activeChainId || Number(deployed.chainId) === Number(activeChainId))
    ) {
      return {
        chainId: Number(deployed.chainId),
        institutionRegistryAddress: deployed.institutionRegistryAddress,
        certificateRegistryAddress: deployed.certificateRegistryAddress,
      };
    }

    return {
      chainId: deployed ? Number(deployed.chainId) : TARGET_CHAIN_ID,
      institutionRegistryAddress:
        CONTRACTS.institutionRegistryAddress || deployed?.institutionRegistryAddress || "",
      certificateRegistryAddress:
        CONTRACTS.certificateRegistryAddress || deployed?.certificateRegistryAddress || "",
    };
  }

  function normalizeCertificateId(rawInput) {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) {
      throw new Error("Please enter a certificate ID.");
    }
    if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
      return trimmed.toLowerCase();
    }
    if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
      throw new Error("Hex certificate IDs must be exactly 32 bytes (0x + 64 hex characters).");
    }
    return global.ethers.id(trimmed);
  }

  function shortAddress(address) {
    if (!address || address.length < 10) return address || "-";
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  function formatTimestamp(unixSeconds) {
    const num = Number(unixSeconds);
    if (!num) return "-";
    return new Date(num * 1000).toLocaleString();
  }

  global.CertiChainConfig = {
    TARGET_CHAIN_ID,
    NETWORKS,
    CONTRACTS,
    INSTITUTION_REGISTRY_ABI,
    CERTIFICATE_REGISTRY_ABI,
    VERIFICATION_STATUS,
    resolveContracts,
    normalizeCertificateId,
    shortAddress,
    formatTimestamp,
  };
})(window);
