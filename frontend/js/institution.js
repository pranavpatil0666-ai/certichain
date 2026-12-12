// Institution issuance, revocation, IPFS upload/download, and admin controls
(function (global) {
  const { CertiChainConfig, CertiChainWallet, CertiChainHashing, CertiChainIpfs } = global;
  const LOCAL_STORAGE_KEY = "certichain_issued_records_v1";

  function loadLocalRecords() {
    try {
      const raw = global.localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalRecord(record) {
    const existing = loadLocalRecords().filter(
      (item) => item.certificateId.toLowerCase() !== record.certificateId.toLowerCase(),
    );
    existing.unshift(record);
    global.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing.slice(0, 100)));
  }

  function setStatusBanner(el, type, message, txHash, chainId) {
    if (!el) return;
    el.hidden = !message;
    el.className = `status-banner status-${type}`;
    el.textContent = "";

    const textNode = document.createElement("div");
    textNode.textContent = message;
    el.appendChild(textNode);

    const explorer = CertiChainConfig.NETWORKS[Number(chainId)]?.explorerBase;
    if (txHash && explorer) {
      const link = document.createElement("a");
      link.href = `${explorer}/tx/${txHash}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "tx-link";
      link.textContent = `View transaction (${CertiChainConfig.shortAddress(txHash)})`;
      el.appendChild(link);
    } else if (txHash) {
      const hashLine = document.createElement("div");
      hashLine.className = "mono small";
      hashLine.textContent = `Tx: ${txHash}`;
      el.appendChild(hashLine);
    }
  }

  function renderVerificationQr(containerEl, urlTextEl, rawIdOrHex) {
    if (!containerEl || typeof global.qrcode !== "function") return;
    const verifyUrl = new URL("verify.html", global.location.href);
    verifyUrl.searchParams.set("id", rawIdOrHex);
    const fullUrl = verifyUrl.toString();

    const qr = global.qrcode(0, "M");
    qr.addData(fullUrl);
    qr.make();
    containerEl.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2 });

    if (urlTextEl) {
      urlTextEl.href = fullUrl;
      urlTextEl.textContent = fullUrl;
    }
  }

  function generateRandomCertificateId() {
    const bytes = new Uint8Array(6);
    global.crypto.getRandomValues(bytes);
    const code = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const year = new Date().getFullYear();
    return `CERT-${year}-${code}`;
  }

  async function inspectRole(account) {
    if (!account) {
      return { isAdmin: false, isAuthorized: false, adminAddress: null, error: null };
    }
    try {
      const { institutionRegistry } = await CertiChainWallet.getContracts({ readOnly: false });
      const [adminAddress, isAuthorized] = await Promise.all([
        institutionRegistry.admin(),
        institutionRegistry.isAuthorizedInstitution(account),
      ]);
      return {
        isAdmin: adminAddress.toLowerCase() === account.toLowerCase(),
        isAuthorized,
        adminAddress,
        error: null,
      };
    } catch (err) {
      return {
        isAdmin: false,
        isAuthorized: false,
        adminAddress: null,
        error: CertiChainWallet.extractErrorMessage(err),
      };
    }
  }

  function initAdminPanel(onRoleUpdated) {
    const adminPanel = document.getElementById("admin-panel");
    const targetInput = document.getElementById("admin-institution-address");
    const authorizeBtn = document.getElementById("authorize-institution-btn");
    const disableBtn = document.getElementById("disable-institution-btn");
    const adminStatus = document.getElementById("admin-tx-status");
    if (!adminPanel) return;

    async function handleAdminTx(action) {
      const address = (targetInput?.value || "").trim();
      if (!global.ethers.isAddress(address)) {
        setStatusBanner(adminStatus, "error", "Please enter a valid Ethereum wallet address.");
        return;
      }

      try {
        setStatusBanner(adminStatus, "pending", "Waiting for MetaMask signature...");
        const { institutionRegistry, chainId } = await CertiChainWallet.getContracts();
        const tx =
          action === "authorize"
            ? await institutionRegistry.authorizeInstitution(address)
            : await institutionRegistry.disableInstitution(address);

        setStatusBanner(
          adminStatus,
          "pending",
          "Transaction submitted. Waiting for confirmation...",
          tx.hash,
          chainId,
        );
        await tx.wait();
        setStatusBanner(
          adminStatus,
          "success",
          `Institution ${CertiChainConfig.shortAddress(address)} ${
            action === "authorize" ? "authorized" : "disabled"
          } successfully.`,
          tx.hash,
          chainId,
        );
        if (onRoleUpdated) await onRoleUpdated();
      } catch (err) {
        setStatusBanner(adminStatus, "error", CertiChainWallet.extractErrorMessage(err));
      }
    }

    authorizeBtn?.addEventListener("click", () => handleAdminTx("authorize"));
    disableBtn?.addEventListener("click", () => handleAdminTx("disable"));
  }

  function initIpfsControls() {
    const modeSelect = document.getElementById("ipfs-mode-select");
    const pinataGroup = document.getElementById("ipfs-pinata-group");
    const localGroup = document.getElementById("ipfs-local-group");
    const jwtInput = document.getElementById("ipfs-pinata-jwt");
    const nodeInput = document.getElementById("ipfs-node-url");
    const gatewayInput = document.getElementById("ipfs-gateway-url");
    const saveBtn = document.getElementById("save-ipfs-settings-btn");
    const statusEl = document.getElementById("ipfs-upload-status");

    if (!modeSelect || !CertiChainIpfs) return;

    function syncProviderFields() {
      const isLocal = modeSelect.value === "local";
      if (pinataGroup) pinataGroup.hidden = isLocal;
      if (localGroup) localGroup.hidden = !isLocal;
    }

    const saved = CertiChainIpfs.loadSettings();
    modeSelect.value = saved.mode;
    if (jwtInput) jwtInput.value = saved.pinataJwt;
    if (nodeInput) nodeInput.value = saved.apiUrl;
    if (gatewayInput) gatewayInput.value = saved.gatewayBase;
    syncProviderFields();

    modeSelect.addEventListener("change", syncProviderFields);

    saveBtn?.addEventListener("click", () => {
      CertiChainIpfs.saveSettings({
        mode: modeSelect.value,
        pinataJwt: jwtInput?.value.trim() || "",
        apiUrl: nodeInput?.value.trim() || "http://127.0.0.1:5001",
        gatewayBase: gatewayInput?.value.trim() || "https://ipfs.io/ipfs/",
      });
      if (statusEl) statusEl.textContent = "IPFS settings saved in this browser.";
    });
  }

  function initIssuePage() {
    const authGateMessage = document.getElementById("issue-auth-gate");
    const issueForm = document.getElementById("issue-form");
    const roleBadge = document.getElementById("institution-role-badge");
    const adminPanel = document.getElementById("admin-panel");
    const certIdInput = document.getElementById("certificate-id-input");
    const generateIdBtn = document.getElementById("generate-id-btn");
    const fileInput = document.getElementById("certificate-file-input");
    const labelInput = document.getElementById("certificate-label-input");
    const computedHashEl = document.getElementById("computed-hash-preview");
    const normalizedIdEl = document.getElementById("normalized-id-preview");
    const ipfsToggle = document.getElementById("ipfs-upload-toggle");
    const ipfsCidInput = document.getElementById("certificate-ipfs-cid");
    const uploadIpfsBtn = document.getElementById("upload-ipfs-btn");
    const ipfsStatusEl = document.getElementById("ipfs-upload-status");
    const issueBtn = document.getElementById("issue-submit-btn");
    const txStatusEl = document.getElementById("issue-tx-status");
    const receiptCard = document.getElementById("issued-receipt-card");
    const qrContainer = document.getElementById("issued-qr-container");
    const qrUrlLink = document.getElementById("issued-verify-url");
    const receiptIdEl = document.getElementById("receipt-cert-id");
    const receiptHashEl = document.getElementById("receipt-doc-hash");
    const receiptIpfsEl = document.getElementById("receipt-ipfs-cid");
    const receiptDownloadBtn = document.getElementById("receipt-download-ipfs-btn");

    if (!issueForm) return;

    let lastFileHash = "";
    let lastIssuedCid = "";
    let lastIssuedRawId = "";

    initIpfsControls();

    async function updateRoleUi() {
      const state = CertiChainWallet.getState();
      if (!state.connected) {
        if (roleBadge) {
          roleBadge.textContent = "Wallet disconnected";
          roleBadge.className = "badge badge-neutral";
        }
        if (authGateMessage) {
          authGateMessage.hidden = false;
          authGateMessage.textContent =
            "Connect an authorized institution wallet in MetaMask to issue certificates.";
        }
        issueForm.hidden = true;
        if (adminPanel) adminPanel.hidden = true;
        return;
      }

      const role = await inspectRole(state.account);
      if (adminPanel) {
        adminPanel.hidden = !role.isAdmin;
      }

      if (role.error) {
        if (roleBadge) {
          roleBadge.textContent = "Contract unavailable";
          roleBadge.className = "badge badge-warning";
        }
        if (authGateMessage) {
          authGateMessage.hidden = false;
          authGateMessage.textContent = role.error;
        }
        issueForm.hidden = true;
        return;
      }

      if (role.isAuthorized) {
        if (roleBadge) {
          roleBadge.textContent = role.isAdmin
            ? "Authorized Institution + Admin"
            : "Authorized Institution";
          roleBadge.className = "badge badge-success";
        }
        if (authGateMessage) authGateMessage.hidden = true;
        issueForm.hidden = false;
      } else {
        if (roleBadge) {
          roleBadge.textContent = role.isAdmin ? "Platform Admin (Not Issuer)" : "Not Authorized";
          roleBadge.className = "badge badge-warning";
        }
        if (authGateMessage) {
          authGateMessage.hidden = false;
          authGateMessage.textContent = role.isAdmin
            ? "Your wallet is the platform administrator. Authorize your institution address below before issuing certificates."
            : "This wallet is not authorized to issue certificates. Ask the platform administrator to authorize your address.";
        }
        issueForm.hidden = true;
      }
    }

    initAdminPanel(updateRoleUi);
    CertiChainWallet.onChange(() => {
      updateRoleUi().catch(console.error);
    });
    updateRoleUi().catch(console.error);

    generateIdBtn?.addEventListener("click", () => {
      const generated = generateRandomCertificateId();
      certIdInput.value = generated;
      try {
        normalizedIdEl.textContent = CertiChainConfig.normalizeCertificateId(generated);
      } catch (_) {
        normalizedIdEl.textContent = "-";
      }
    });

    certIdInput?.addEventListener("input", () => {
      const val = certIdInput.value.trim();
      if (!val) {
        normalizedIdEl.textContent = "-";
        return;
      }
      try {
        normalizedIdEl.textContent = CertiChainConfig.normalizeCertificateId(val);
      } catch (err) {
        normalizedIdEl.textContent = err.message;
      }
    });

    fileInput?.addEventListener("change", async () => {
      lastFileHash = "";
      if (ipfsCidInput) ipfsCidInput.value = "";
      if (ipfsStatusEl) ipfsStatusEl.textContent = "";
      const file = fileInput.files?.[0];
      if (!file) {
        computedHashEl.textContent = "Select a file to compute SHA-256";
        return;
      }
      try {
        computedHashEl.textContent = "Calculating SHA-256...";
        lastFileHash = await CertiChainHashing.sha256File(file);
        computedHashEl.textContent = lastFileHash;
      } catch (err) {
        computedHashEl.textContent = err.message;
      }
    });

    async function performIpfsUpload() {
      const file = fileInput.files?.[0];
      const modeSelect = document.getElementById("ipfs-mode-select");
      const jwtInput = document.getElementById("ipfs-pinata-jwt");
      const nodeInput = document.getElementById("ipfs-node-url");
      const gatewayInput = document.getElementById("ipfs-gateway-url");

      const currentSettings = CertiChainIpfs.saveSettings({
        mode: modeSelect?.value || "pinata",
        pinataJwt: jwtInput?.value.trim() || "",
        apiUrl: nodeInput?.value.trim() || "http://127.0.0.1:5001",
        gatewayBase: gatewayInput?.value.trim() || "https://ipfs.io/ipfs/",
      });

      if (ipfsStatusEl) ipfsStatusEl.textContent = "Uploading file to IPFS...";
      const uploaded = await CertiChainIpfs.uploadFileToIpfs(file, currentSettings);
      if (ipfsCidInput) ipfsCidInput.value = uploaded.cid;
      if (ipfsToggle) ipfsToggle.checked = true;
      if (ipfsStatusEl) ipfsStatusEl.textContent = `Uploaded to IPFS: ${uploaded.cid}`;
      return uploaded.cid;
    }

    uploadIpfsBtn?.addEventListener("click", async () => {
      try {
        uploadIpfsBtn.disabled = true;
        await performIpfsUpload();
      } catch (err) {
        if (ipfsStatusEl) ipfsStatusEl.textContent = err.message;
      } finally {
        uploadIpfsBtn.disabled = false;
      }
    });

    receiptDownloadBtn?.addEventListener("click", async () => {
      if (!lastIssuedCid) return;
      try {
        receiptDownloadBtn.disabled = true;
        receiptDownloadBtn.textContent = "Downloading...";
        await CertiChainIpfs.downloadFromIpfs(lastIssuedCid, lastIssuedRawId || "certificate");
      } catch (err) {
        alert(err.message);
      } finally {
        receiptDownloadBtn.disabled = false;
        receiptDownloadBtn.textContent = "Download Certificate (IPFS)";
      }
    });

    issueForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      receiptCard.hidden = true;

      const rawId = certIdInput.value.trim();
      const label = (labelInput?.value || "").trim();
      const file = fileInput.files?.[0];

      try {
        const certificateId = CertiChainConfig.normalizeCertificateId(rawId);
        const documentHash = lastFileHash || (await CertiChainHashing.sha256File(file));

        issueBtn.disabled = true;

        let ipfsCid = CertiChainIpfs.cleanCid(ipfsCidInput?.value || "");
        if (!ipfsCid && ipfsToggle?.checked) {
          setStatusBanner(txStatusEl, "pending", "Uploading certificate file to IPFS...");
          ipfsCid = await performIpfsUpload();
        }

        setStatusBanner(txStatusEl, "pending", "Waiting for MetaMask transaction approval...");

        const { certificateRegistry, chainId } = await CertiChainWallet.getContracts();
        const tx = ipfsCid
          ? await certificateRegistry.issueCertificateWithIpfs(certificateId, documentHash, ipfsCid)
          : await certificateRegistry.issueCertificate(certificateId, documentHash);

        setStatusBanner(
          txStatusEl,
          "pending",
          "Issuance transaction submitted. Waiting for confirmation...",
          tx.hash,
          chainId,
        );
        await tx.wait();

        const state = CertiChainWallet.getState();
        saveLocalRecord({
          certificateId,
          rawId,
          label: label || "Untitled record",
          issuer: state.account,
          txHash: tx.hash,
          ipfsCid,
          issuedAt: Math.floor(Date.now() / 1000),
        });

        setStatusBanner(
          txStatusEl,
          "success",
          "Certificate registered on-chain successfully.",
          tx.hash,
          chainId,
        );

        lastIssuedCid = ipfsCid;
        lastIssuedRawId = rawId;
        receiptIdEl.textContent = `${rawId} (${certificateId})`;
        receiptHashEl.textContent = documentHash;

        if (receiptIpfsEl) {
          receiptIpfsEl.textContent = "";
          if (ipfsCid) {
            const link = document.createElement("a");
            link.href = CertiChainIpfs.getGatewayUrl(ipfsCid);
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = ipfsCid;
            receiptIpfsEl.appendChild(link);
          } else {
            receiptIpfsEl.textContent = "-";
          }
        }
        if (receiptDownloadBtn) {
          receiptDownloadBtn.hidden = !ipfsCid;
        }

        renderVerificationQr(qrContainer, qrUrlLink, rawId);
        receiptCard.hidden = false;
      } catch (err) {
        setStatusBanner(txStatusEl, "error", CertiChainWallet.extractErrorMessage(err));
      } finally {
        issueBtn.disabled = false;
      }
    });
  }

  function initDashboardPage() {
    const recordsBody = document.getElementById("dashboard-records-body");
    const emptyState = document.getElementById("dashboard-empty-state");
    const roleBadge = document.getElementById("dashboard-role-badge");
    const txStatusEl = document.getElementById("dashboard-tx-status");
    const refreshBtn = document.getElementById("refresh-dashboard-btn");
    const adminPanel = document.getElementById("admin-panel");
    const manualRevokeForm = document.getElementById("manual-revoke-form");
    const manualRevokeInput = document.getElementById("manual-revoke-id");

    if (!recordsBody) return;

    async function revokeById(certificateId) {
      try {
        setStatusBanner(txStatusEl, "pending", "Waiting for MetaMask signature to revoke...");
        const { certificateRegistry, chainId } = await CertiChainWallet.getContracts();
        const tx = await certificateRegistry.revokeCertificate(certificateId);
        setStatusBanner(
          txStatusEl,
          "pending",
          "Revocation transaction submitted. Waiting for confirmation...",
          tx.hash,
          chainId,
        );
        await tx.wait();
        setStatusBanner(
          txStatusEl,
          "success",
          "Certificate revoked on-chain.",
          tx.hash,
          chainId,
        );
        await loadDashboard();
      } catch (err) {
        setStatusBanner(txStatusEl, "error", CertiChainWallet.extractErrorMessage(err));
      }
    }

    async function loadDashboard() {
      const state = CertiChainWallet.getState();
      recordsBody.innerHTML = "";

      if (!state.connected) {
        if (roleBadge) {
          roleBadge.textContent = "Wallet disconnected";
          roleBadge.className = "badge badge-neutral";
        }
        if (adminPanel) adminPanel.hidden = true;
        if (emptyState) {
          emptyState.hidden = false;
          emptyState.textContent = "Connect your institution wallet to view issued records.";
        }
        return;
      }

      const role = await inspectRole(state.account);
      if (adminPanel) adminPanel.hidden = !role.isAdmin;

      if (role.error) {
        if (roleBadge) {
          roleBadge.textContent = "Contract unavailable";
          roleBadge.className = "badge badge-warning";
        }
        if (emptyState) {
          emptyState.hidden = false;
          emptyState.textContent = role.error;
        }
        return;
      }

      if (roleBadge) {
        roleBadge.textContent = role.isAuthorized
          ? role.isAdmin
            ? "Authorized Institution + Admin"
            : "Authorized Institution"
          : role.isAdmin
            ? "Platform Admin"
            : "Not Authorized";
        roleBadge.className = `badge ${role.isAuthorized ? "badge-success" : "badge-warning"}`;
      }

      try {
        const { certificateRegistry } = await CertiChainWallet.getContracts({ readOnly: false });
        const localById = new Map();
        for (const item of loadLocalRecords()) {
          if (!item.issuer || item.issuer.toLowerCase() === state.account.toLowerCase()) {
            localById.set(item.certificateId.toLowerCase(), item);
          }
        }

        const mergedIds = new Set(localById.keys());
        try {
          const filter = certificateRegistry.filters.CertificateIssued(null, state.account);
          const logs = await certificateRegistry.queryFilter(filter, 0, "latest");
          for (const log of logs) {
            const id = log.args.certificateId.toLowerCase();
            mergedIds.add(id);
            if (!localById.has(id)) {
              localById.set(id, {
                certificateId: log.args.certificateId,
                rawId: log.args.certificateId,
                label: "On-chain record",
                txHash: log.transactionHash,
                ipfsCid: log.args.ipfsCid || "",
              });
            }
          }
        } catch (_) {
          // Some RPC providers restrict wide eth_getLogs queries
        }

        const rows = [];
        for (const id of mergedIds) {
          const meta = localById.get(id);
          const onChain = await certificateRegistry.getCertificate(meta.certificateId);
          if (!onChain.exists) continue;
          if (onChain.issuer.toLowerCase() !== state.account.toLowerCase()) continue;
          rows.push({
            certificateId: meta.certificateId,
            rawId: meta.rawId || meta.certificateId,
            label: meta.label || "-",
            issuedAt: onChain.issuedAt,
            revoked: onChain.revoked,
            ipfsCid: onChain.ipfsCid || meta.ipfsCid || "",
          });
        }

        rows.sort((a, b) => Number(b.issuedAt) - Number(a.issuedAt));

        if (rows.length === 0) {
          if (emptyState) {
            emptyState.hidden = false;
            emptyState.textContent = "No issued certificates found for this wallet yet.";
          }
          return;
        }

        if (emptyState) emptyState.hidden = true;

        for (const row of rows) {
          const tr = document.createElement("tr");

          const idCell = document.createElement("td");
          const idLink = document.createElement("a");
          idLink.href = `verify.html?id=${encodeURIComponent(row.rawId)}`;
          idLink.textContent = row.rawId;
          idLink.className = "mono";
          idCell.appendChild(idLink);

          const labelCell = document.createElement("td");
          labelCell.textContent = row.label;

          const dateCell = document.createElement("td");
          dateCell.textContent = CertiChainConfig.formatTimestamp(row.issuedAt);

          const statusCell = document.createElement("td");
          const statusSpan = document.createElement("span");
          statusSpan.className = `badge ${row.revoked ? "badge-danger" : "badge-success"}`;
          statusSpan.textContent = row.revoked ? "Revoked" : "Active";
          statusCell.appendChild(statusSpan);

          const ipfsCell = document.createElement("td");
          if (row.ipfsCid && CertiChainIpfs) {
            const downloadBtn = document.createElement("button");
            downloadBtn.type = "button";
            downloadBtn.className = "btn btn-secondary btn-sm";
            downloadBtn.textContent = "Download";
            downloadBtn.addEventListener("click", async () => {
              try {
                downloadBtn.disabled = true;
                downloadBtn.textContent = "Downloading...";
                await CertiChainIpfs.downloadFromIpfs(row.ipfsCid, row.rawId);
              } catch (err) {
                alert(err.message);
              } finally {
                downloadBtn.disabled = false;
                downloadBtn.textContent = "Download";
              }
            });
            ipfsCell.appendChild(downloadBtn);
          } else {
            ipfsCell.textContent = "-";
          }

          const actionCell = document.createElement("td");
          if (!row.revoked) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn btn-danger btn-sm";
            btn.textContent = "Revoke";
            btn.addEventListener("click", () => {
              if (
                global.confirm(
                  `Revoke certificate ${row.rawId}? This action cannot be undone on-chain.`,
                )
              ) {
                revokeById(row.certificateId);
              }
            });
            actionCell.appendChild(btn);
          } else {
            actionCell.textContent = "-";
          }

          tr.append(idCell, labelCell, dateCell, statusCell, ipfsCell, actionCell);
          recordsBody.appendChild(tr);
        }
      } catch (err) {
        if (emptyState) {
          emptyState.hidden = false;
          emptyState.textContent = CertiChainWallet.extractErrorMessage(err);
        }
      }
    }

    initAdminPanel(loadDashboard);
    CertiChainWallet.onChange(() => {
      loadDashboard().catch(console.error);
    });
    loadDashboard().catch(console.error);
    refreshBtn?.addEventListener("click", () => loadDashboard().catch(console.error));

    manualRevokeForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const normalized = CertiChainConfig.normalizeCertificateId(manualRevokeInput.value);
        if (
          global.confirm(
            `Revoke certificate ${manualRevokeInput.value.trim()}? This cannot be undone.`,
          )
        ) {
          await revokeById(normalized);
        }
      } catch (err) {
        setStatusBanner(txStatusEl, "error", CertiChainWallet.extractErrorMessage(err));
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initIssuePage();
    initDashboardPage();
  });
})(window);
