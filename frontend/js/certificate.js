(function () {
  const { CertiChainConfig, CertiChainWallet, CertiChainHashing, CertiChainIpfs } = window;

  const RESULT_COPY = {
    VALID: {
      title: "Valid",
      badgeClass: "badge-success",
      panelClass: "result-valid",
      description:
        "The uploaded file matches the SHA-256 hash registered on-chain and the certificate is active.",
    },
    HASH_MISMATCH: {
      title: "Hash Mismatch",
      badgeClass: "badge-warning",
      panelClass: "result-mismatch",
      description:
        "A record exists for this ID, but the uploaded file produces a different SHA-256 hash.",
    },
    REVOKED: {
      title: "Revoked",
      badgeClass: "badge-danger",
      panelClass: "result-revoked",
      description: "This certificate has been revoked by the issuing institution.",
    },
    NOT_FOUND: {
      title: "Not Found",
      badgeClass: "badge-neutral",
      panelClass: "result-not-found",
      description: "No certificate record exists for this ID.",
    },
  };

  function formatAddressOrDash(addr) {
    if (!addr || addr === global.ethers?.ZeroAddress) return "-";
    return addr;
  }

  function renderIpfsField(el, cid) {
    if (!el) return;
    el.textContent = "";
    if (!cid) {
      el.textContent = "-";
      return;
    }
    const link = document.createElement("a");
    link.href = CertiChainIpfs.getGatewayUrl(cid);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = cid;
    el.appendChild(link);
  }

  function initVerifyPage() {
    const form = document.getElementById("verify-form");
    if (!form) return;

    const idInput = document.getElementById("verify-cert-id");
    const lookupBtn = document.getElementById("lookup-cert-btn");
    const fileInput = document.getElementById("verify-file-input");
    const fileHashPreview = document.getElementById("verify-file-hash");
    const submitBtn = document.getElementById("verify-submit-btn");
    const errorEl = document.getElementById("verify-error-banner");

    const lookupCard = document.getElementById("verify-lookup-card");
    const lookupStatusBadge = document.getElementById("lookup-status-badge");
    const lookupIssuer = document.getElementById("lookup-meta-issuer");
    const lookupIssuedTo = document.getElementById("lookup-meta-issued-to");
    const lookupIssuedAt = document.getElementById("lookup-meta-issued-at");
    const lookupHash = document.getElementById("lookup-meta-hash");
    const lookupIpfs = document.getElementById("lookup-meta-ipfs");
    const lookupIpfsActions = document.getElementById("lookup-ipfs-actions");
    const lookupDownloadBtn = document.getElementById("lookup-download-ipfs-btn");
    const lookupVerifyBtn = document.getElementById("lookup-verify-ipfs-btn");
    const lookupIpfsStatus = document.getElementById("lookup-ipfs-status");

    const resultCard = document.getElementById("verify-result-card");
    const resultTitle = document.getElementById("verify-result-title");
    const resultBadge = document.getElementById("verify-result-badge");
    const resultDesc = document.getElementById("verify-result-desc");
    const metaIssuer = document.getElementById("verify-meta-issuer");
    const metaIssuedTo = document.getElementById("verify-meta-issued-to");
    const metaIssuedAt = document.getElementById("verify-meta-issued-at");
    const metaOnChainHash = document.getElementById("verify-meta-onchain-hash");
    const metaSuppliedHash = document.getElementById("verify-meta-supplied-hash");
    const metaIpfs = document.getElementById("verify-meta-ipfs");
    const resultIpfsActions = document.getElementById("verify-result-ipfs-actions");
    const resultDownloadBtn = document.getElementById("result-download-ipfs-btn");

    let computedFileHash = "";
    let activeIpfsCid = "";

    function showError(msg) {
      errorEl.hidden = !msg;
      errorEl.textContent = msg || "";
    }

    function showLookupStatus(type, msg) {
      if (!lookupIpfsStatus) return;
      lookupIpfsStatus.hidden = !msg;
      lookupIpfsStatus.className = `status-banner status-${type}`;
      lookupIpfsStatus.textContent = msg || "";
    }

    async function verifyWithHash(certificateId, suppliedHash) {
      const { certificateRegistry } = await CertiChainWallet.getContracts({ readOnly: true });
      const [verification, record] = await Promise.all([
        certificateRegistry.getVerificationStatus(certificateId, suppliedHash),
        certificateRegistry.getCertificate(certificateId),
      ]);

      const statusCode = Number(verification.status);
      const outcomeKey = CertiChainConfig.VERIFICATION_STATUS[statusCode] || "NOT_FOUND";
      const copy = RESULT_COPY[outcomeKey];
      const ipfsCid = record.exists ? record.ipfsCid || "" : "";

      activeIpfsCid = ipfsCid;
      resultCard.hidden = false;
      resultCard.className = `card result-card ${copy.panelClass}`;
      resultTitle.textContent = copy.title;
      resultBadge.textContent = outcomeKey.replace("_", " ");
      resultBadge.className = `badge ${copy.badgeClass}`;
      resultDesc.textContent = copy.description;

      metaIssuer.textContent = record.exists ? record.issuer : "-";
      if (metaIssuedTo) {
        metaIssuedTo.textContent = record.exists ? formatAddressOrDash(record.issuedTo) : "-";
      }
      metaIssuedAt.textContent = record.exists
        ? CertiChainConfig.formatTimestamp(record.issuedAt)
        : "-";
      metaOnChainHash.textContent = record.exists ? record.documentHash : "-";
      metaSuppliedHash.textContent = suppliedHash;
      renderIpfsField(metaIpfs, ipfsCid);

      if (resultIpfsActions) {
        resultIpfsActions.hidden = !ipfsCid;
      }
    }

    async function lookupById() {
      showError("");
      showLookupStatus("neutral", "");
      try {
        const certificateId = CertiChainConfig.normalizeCertificateId(idInput.value);
        if (lookupBtn) lookupBtn.disabled = true;

        const { certificateRegistry } = await CertiChainWallet.getContracts({ readOnly: true });
        const record = await certificateRegistry.getCertificate(certificateId);

        lookupCard.hidden = false;
        if (!record.exists) {
          activeIpfsCid = "";
          lookupStatusBadge.textContent = "NOT FOUND";
          lookupStatusBadge.className = "badge badge-neutral";
          lookupIssuer.textContent = "-";
          if (lookupIssuedTo) lookupIssuedTo.textContent = "-";
          lookupIssuedAt.textContent = "-";
          lookupHash.textContent = "-";
          renderIpfsField(lookupIpfs, "");
          lookupIpfsActions.hidden = true;
          return;
        }

        activeIpfsCid = record.ipfsCid || "";
        lookupStatusBadge.textContent = record.revoked ? "REVOKED" : "ACTIVE";
        lookupStatusBadge.className = `badge ${record.revoked ? "badge-danger" : "badge-success"}`;
        lookupIssuer.textContent = record.issuer;
        if (lookupIssuedTo) lookupIssuedTo.textContent = formatAddressOrDash(record.issuedTo);
        lookupIssuedAt.textContent = CertiChainConfig.formatTimestamp(record.issuedAt);
        lookupHash.textContent = record.documentHash;
        renderIpfsField(lookupIpfs, activeIpfsCid);
        lookupIpfsActions.hidden = !activeIpfsCid;
      } catch (err) {
        showError(CertiChainWallet.extractErrorMessage(err));
      } finally {
        if (lookupBtn) lookupBtn.disabled = false;
      }
    }

    async function handleIpfsDownload(button) {
      if (!activeIpfsCid) return;
      const originalLabel = button.textContent;
      try {
        button.disabled = true;
        button.textContent = "Downloading...";
        await CertiChainIpfs.downloadFromIpfs(activeIpfsCid, idInput.value.trim() || "certificate");
      } catch (err) {
        showError(err.message);
      } finally {
        button.disabled = false;
        button.textContent = originalLabel;
      }
    }

    lookupBtn?.addEventListener("click", lookupById);
    lookupDownloadBtn?.addEventListener("click", () => handleIpfsDownload(lookupDownloadBtn));
    resultDownloadBtn?.addEventListener("click", () => handleIpfsDownload(resultDownloadBtn));

    lookupVerifyBtn?.addEventListener("click", async () => {
      if (!activeIpfsCid) return;
      showError("");
      try {
        lookupVerifyBtn.disabled = true;
        showLookupStatus("pending", "Fetching file from IPFS and computing SHA-256...");
        const fetched = await CertiChainIpfs.fetchFromIpfs(activeIpfsCid);
        const ipfsHash = await CertiChainIpfs.sha256Bytes(fetched.bytes);
        const certificateId = CertiChainConfig.normalizeCertificateId(idInput.value);
        await verifyWithHash(certificateId, ipfsHash);
        showLookupStatus("success", `Fetched from ${fetched.url} and verified hash.`);
      } catch (err) {
        showLookupStatus("error", CertiChainWallet.extractErrorMessage(err));
      } finally {
        lookupVerifyBtn.disabled = false;
      }
    });

    fileInput?.addEventListener("change", async () => {
      computedFileHash = "";
      const file = fileInput.files?.[0];
      if (!file) {
        fileHashPreview.textContent = "Select a file to compute SHA-256";
        return;
      }
      try {
        fileHashPreview.textContent = "Hashing file...";
        computedFileHash = await CertiChainHashing.sha256File(file);
        fileHashPreview.textContent = computedFileHash;
      } catch (err) {
        fileHashPreview.textContent = err.message;
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showError("");
      resultCard.hidden = true;

      try {
        const certificateId = CertiChainConfig.normalizeCertificateId(idInput.value);
        const file = fileInput.files?.[0];
        const suppliedHash = computedFileHash || (await CertiChainHashing.sha256File(file));

        submitBtn.disabled = true;
        submitBtn.textContent = "Checking...";
        await verifyWithHash(certificateId, suppliedHash);
      } catch (err) {
        showError(CertiChainWallet.extractErrorMessage(err));
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Verify Certificate";
      }
    });

    // Pre-fill ID and run lookup when opened from a verification QR link (?id=...)
    const params = new URLSearchParams(window.location.search);
    const presetId = params.get("id");
    if (presetId && idInput) {
      idInput.value = presetId;
      lookupById().catch(console.error);
    }
  }

  document.addEventListener("DOMContentLoaded", initVerifyPage);
})();
