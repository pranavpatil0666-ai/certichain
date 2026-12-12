// MetaMask connection, network check, and contract setup
(function (global) {
  const { ethers, CertiChainConfig } = global;

  const ERROR_MESSAGES = {
    NotAdmin: "Only the platform administrator wallet can perform this action.",
    ZeroAddress: "Address cannot be the zero address.",
    InstitutionAlreadyAuthorized: "That institution address is already authorized.",
    InstitutionNotAuthorized: "That institution address is not currently authorized.",
    UnauthorizedInstitution: "Connected wallet is not an authorized institution.",
    InvalidCertificateId: "Certificate ID cannot be zero.",
    InvalidDocumentHash: "Certificate file hash cannot be zero.",
    CertificateAlreadyExists: "A certificate with this ID has already been registered.",
    CertificateNotFound: "No certificate record was found for that ID.",
    NotOriginalIssuer: "Only the original issuing institution can revoke this certificate.",
    CertificateAlreadyRevoked: "This certificate has already been revoked.",
  };

  let provider = null;
  let signer = null;
  let currentAccount = null;
  let currentChainId = null;
  const listeners = new Set();

  function hasInjectedWallet() {
    return typeof global.ethereum !== "undefined";
  }

  function getNetworkLabel(chainId) {
    if (!chainId) return "Not connected";
    const known = CertiChainConfig.NETWORKS[Number(chainId)];
    return known ? `${known.name} (${chainId})` : `Chain ID ${chainId}`;
  }

  function isSupportedNetwork(chainId) {
    const id = Number(chainId);
    return id === CertiChainConfig.TARGET_CHAIN_ID || id === 31337;
  }

  async function refreshWalletState() {
    if (!hasInjectedWallet()) {
      provider = null;
      signer = null;
      currentAccount = null;
      currentChainId = null;
      notifyListeners();
      return getState();
    }

    provider = new ethers.BrowserProvider(global.ethereum);
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);

    const accounts = await provider.send("eth_accounts", []);
    if (accounts.length > 0) {
      signer = await provider.getSigner();
      currentAccount = await signer.getAddress();
    } else {
      signer = null;
      currentAccount = null;
    }

    notifyListeners();
    return getState();
  }

  async function connectWallet() {
    if (!hasInjectedWallet()) {
      throw new Error("MetaMask (window.ethereum) was not detected in this browser.");
    }

    provider = new ethers.BrowserProvider(global.ethereum);
    await provider.send("eth_requestAccounts", []);
    return refreshWalletState();
  }

  async function switchToSepolia() {
    if (!hasInjectedWallet()) {
      throw new Error("MetaMask is required to switch networks.");
    }
    const target = CertiChainConfig.NETWORKS[CertiChainConfig.TARGET_CHAIN_ID];
    try {
      await global.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: target.chainIdHex }],
      });
    } catch (err) {
      if (err && err.code === 4902) {
        await global.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: target.chainIdHex,
              chainName: target.name,
              rpcUrls: [target.rpcUrl],
              nativeCurrency: target.nativeCurrency,
              blockExplorerUrls: target.explorerBase ? [target.explorerBase] : [],
            },
          ],
        });
      } else {
        throw err;
      }
    }
    return refreshWalletState();
  }

  async function getReadOnlyProvider(preferredChainId) {
    if (provider && currentChainId && isSupportedNetwork(currentChainId)) {
      return { readProvider: provider, chainId: currentChainId };
    }
    const resolved = await CertiChainConfig.resolveContracts(preferredChainId);
    const net =
      CertiChainConfig.NETWORKS[resolved.chainId] ||
      CertiChainConfig.NETWORKS[CertiChainConfig.TARGET_CHAIN_ID];
    return {
      readProvider: new ethers.JsonRpcProvider(net.rpcUrl),
      chainId: net.chainId,
    };
  }

  async function getContracts({ readOnly = false } = {}) {
    if (!readOnly && (!signer || !currentAccount)) {
      throw new Error("Please connect MetaMask first.");
    }

    const activeChainId = currentChainId;
    const resolved = await CertiChainConfig.resolveContracts(activeChainId);

    if (!resolved.institutionRegistryAddress || !resolved.certificateRegistryAddress) {
      throw new Error(
        "Contract addresses are not configured. Deploy the contracts and update frontend/js/config.js.",
      );
    }

    if (readOnly) {
      const { readProvider, chainId } = await getReadOnlyProvider(resolved.chainId);
      const code = await readProvider.getCode(resolved.certificateRegistryAddress);
      if (code === "0x") {
        throw new Error(
          `CertificateRegistry not found at ${resolved.certificateRegistryAddress} on ${getNetworkLabel(chainId)}.`,
        );
      }
      return {
        chainId,
        addresses: resolved,
        institutionRegistry: new ethers.Contract(
          resolved.institutionRegistryAddress,
          CertiChainConfig.INSTITUTION_REGISTRY_ABI,
          readProvider,
        ),
        certificateRegistry: new ethers.Contract(
          resolved.certificateRegistryAddress,
          CertiChainConfig.CERTIFICATE_REGISTRY_ABI,
          readProvider,
        ),
      };
    }

    if (!isSupportedNetwork(currentChainId)) {
      throw new Error(
        `Wrong network (${getNetworkLabel(currentChainId)}). Please switch MetaMask to Ethereum Sepolia.`,
      );
    }

    const code = await provider.getCode(resolved.certificateRegistryAddress);
    if (code === "0x") {
      throw new Error(
        `No contract found at ${resolved.certificateRegistryAddress} on ${getNetworkLabel(currentChainId)}. Check your contract addresses and active network.`,
      );
    }

    return {
      chainId: currentChainId,
      addresses: resolved,
      institutionRegistry: new ethers.Contract(
        resolved.institutionRegistryAddress,
        CertiChainConfig.INSTITUTION_REGISTRY_ABI,
        signer,
      ),
      certificateRegistry: new ethers.Contract(
        resolved.certificateRegistryAddress,
        CertiChainConfig.CERTIFICATE_REGISTRY_ABI,
        signer,
      ),
    };
  }

  function extractErrorMessage(error) {
    if (!error) return "An unknown error occurred.";
    if (error.code === 4001 || error.code === "ACTION_REJECTED") {
      return "Transaction signature was rejected in MetaMask.";
    }

    const data = error.data || error.info?.error?.data;
    if (data && typeof data === "string") {
      const iface = new ethers.Interface([
        ...CertiChainConfig.INSTITUTION_REGISTRY_ABI,
        ...CertiChainConfig.CERTIFICATE_REGISTRY_ABI,
      ]);
      try {
        const decoded = iface.parseError(data);
        if (decoded && ERROR_MESSAGES[decoded.name]) {
          return ERROR_MESSAGES[decoded.name];
        }
      } catch (_) {
        // Fall through to generic extraction
      }
    }

    const msg = error.shortMessage || error.reason || error.message || String(error);
    for (const [errName, friendly] of Object.entries(ERROR_MESSAGES)) {
      if (msg.includes(errName)) return friendly;
    }
    return msg;
  }

  function getState() {
    return {
      hasWallet: hasInjectedWallet(),
      connected: Boolean(currentAccount),
      account: currentAccount,
      chainId: currentChainId,
      networkLabel: getNetworkLabel(currentChainId),
      isTargetSepolia: Number(currentChainId) === CertiChainConfig.TARGET_CHAIN_ID,
      isSupportedNetwork: isSupportedNetwork(currentChainId),
    };
  }

  function onChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function notifyListeners() {
    const state = getState();
    for (const cb of listeners) {
      try {
        cb(state);
      } catch (err) {
        console.error("Wallet listener failed:", err);
      }
    }
  }

  function bindGlobalWalletUi() {
    const connectBtn = document.getElementById("connect-wallet-btn");
    const accountBadge = document.getElementById("wallet-account-badge");
    const networkBadge = document.getElementById("wallet-network-badge");
    const switchBtn = document.getElementById("switch-network-btn");

    const render = (state) => {
      if (connectBtn) {
        if (!state.hasWallet) {
          connectBtn.textContent = "MetaMask Required";
          connectBtn.disabled = false;
        } else if (state.connected) {
          connectBtn.textContent = CertiChainConfig.shortAddress(state.account);
        } else {
          connectBtn.textContent = "Connect MetaMask";
        }
      }
      if (accountBadge) {
        accountBadge.textContent = state.connected
          ? CertiChainConfig.shortAddress(state.account)
          : "Not connected";
      }
      if (networkBadge) {
        networkBadge.textContent = state.networkLabel;
        networkBadge.className = `badge ${
          state.connected && state.isSupportedNetwork
            ? "badge-success"
            : state.connected
              ? "badge-warning"
              : "badge-neutral"
        }`;
      }
      if (switchBtn) {
        switchBtn.hidden = !(state.connected && !state.isSupportedNetwork);
      }
    };

    onChange(render);

    if (connectBtn) {
      connectBtn.addEventListener("click", async () => {
        try {
          await connectWallet();
        } catch (err) {
          alert(extractErrorMessage(err));
        }
      });
    }

    if (switchBtn) {
      switchBtn.addEventListener("click", async () => {
        try {
          await switchToSepolia();
        } catch (err) {
          alert(extractErrorMessage(err));
        }
      });
    }
  }

  if (hasInjectedWallet()) {
    global.ethereum.on("accountsChanged", () => {
      refreshWalletState().catch(console.error);
    });
    global.ethereum.on("chainChanged", () => {
      refreshWalletState().catch(console.error);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindGlobalWalletUi();
    refreshWalletState().catch(console.error);
  });

  global.CertiChainWallet = {
    connectWallet,
    refreshWalletState,
    switchToSepolia,
    getContracts,
    extractErrorMessage,
    getState,
    onChange,
  };
})(window);
