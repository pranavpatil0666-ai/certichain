import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("CertificateRegistry", function () {
  const CERT_ID_1 = ethers.keccak256(ethers.toUtf8Bytes("CERT-2026-001"));
  const CERT_ID_2 = ethers.keccak256(ethers.toUtf8Bytes("CERT-2026-002"));
  const UNKNOWN_CERT_ID = ethers.keccak256(ethers.toUtf8Bytes("CERT-UNKNOWN"));
  const DOC_HASH_1 = ethers.sha256(ethers.toUtf8Bytes("authentic-certificate-pdf-bytes"));
  const DOC_HASH_MODIFIED = ethers.sha256(ethers.toUtf8Bytes("tampered-certificate-pdf-bytes"));

  async function deployRegistries() {
    const [admin, institution1, institution2, outsider] = await ethers.getSigners();

    const institutionRegistry = await ethers.deployContract("InstitutionRegistry");
    await institutionRegistry.waitForDeployment();
    await institutionRegistry.authorizeInstitution(institution1.address);
    await institutionRegistry.authorizeInstitution(institution2.address);

    const certificateRegistry = await ethers.deployContract("CertificateRegistry", [
      await institutionRegistry.getAddress(),
    ]);
    await certificateRegistry.waitForDeployment();

    return {
      institutionRegistry,
      certificateRegistry,
      admin,
      institution1,
      institution2,
      outsider,
    };
  }

  it("rejects deployment with a zero institution registry address", async function () {
    const CertificateRegistry = await ethers.getContractFactory("CertificateRegistry");
    await expect(CertificateRegistry.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      CertificateRegistry,
      "ZeroAddress",
    );
  });

  describe("Issuance", function () {
    it("allows an authorized institution to issue a certificate and stores metadata", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();

      const tx = await certificateRegistry
        .connect(institution1)
        .issueCertificate(CERT_ID_1, DOC_HASH_1);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt.blockNumber);

      await expect(tx)
        .to.emit(certificateRegistry, "CertificateIssued")
        .withArgs(
          CERT_ID_1,
          institution1.address,
          ethers.ZeroAddress,
          DOC_HASH_1,
          BigInt(block.timestamp),
          "",
        );

      const record = await certificateRegistry.getCertificate(CERT_ID_1);
      expect(record.documentHash).to.equal(DOC_HASH_1);
      expect(record.issuer).to.equal(institution1.address);
      expect(record.issuedTo).to.equal(ethers.ZeroAddress);
      expect(record.issuedAt).to.equal(BigInt(block.timestamp));
      expect(record.revoked).to.equal(false);
      expect(record.exists).to.equal(true);
      expect(record.ipfsCid).to.equal("");
    });

    it("stores and emits an IPFS CID when issuing with issueCertificateWithIpfs", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();
      const cid = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

      const tx = await certificateRegistry
        .connect(institution1)
        .issueCertificateWithIpfs(CERT_ID_2, DOC_HASH_1, cid);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt.blockNumber);

      await expect(tx)
        .to.emit(certificateRegistry, "CertificateIssued")
        .withArgs(
          CERT_ID_2,
          institution1.address,
          ethers.ZeroAddress,
          DOC_HASH_1,
          BigInt(block.timestamp),
          cid,
        );

      const record = await certificateRegistry.getCertificate(CERT_ID_2);
      expect(record.exists).to.equal(true);
      expect(record.ipfsCid).to.equal(cid);
      expect(await certificateRegistry.verifyCertificate(CERT_ID_2, DOC_HASH_1)).to.equal(true);
    });

    it("stores recipient address and IPFS CID with issueCertificateFor and allows filtering by issuedTo", async function () {
      const { certificateRegistry, institution1, outsider } = await deployRegistries();
      const cid = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

      await expect(
        certificateRegistry
          .connect(institution1)
          .issueCertificateFor(CERT_ID_2, DOC_HASH_1, ethers.ZeroAddress, cid),
      ).to.be.revertedWithCustomError(certificateRegistry, "ZeroAddress");

      const tx = await certificateRegistry
        .connect(institution1)
        .issueCertificateFor(CERT_ID_2, DOC_HASH_1, outsider.address, cid);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt.blockNumber);

      await expect(tx)
        .to.emit(certificateRegistry, "CertificateIssued")
        .withArgs(
          CERT_ID_2,
          institution1.address,
          outsider.address,
          DOC_HASH_1,
          BigInt(block.timestamp),
          cid,
        );

      const record = await certificateRegistry.getCertificate(CERT_ID_2);
      expect(record.issuedTo).to.equal(outsider.address);
      expect(record.ipfsCid).to.equal(cid);

      const logs = await certificateRegistry.queryFilter(
        certificateRegistry.filters.CertificateIssued(null, null, outsider.address),
      );
      expect(logs.length).to.equal(1);
      expect(logs[0].args.certificateId).to.equal(CERT_ID_2);
    });

    it("rejects issuance from an unauthorized or disabled account", async function () {
      const { institutionRegistry, certificateRegistry, institution1, outsider } =
        await deployRegistries();

      await expect(
        certificateRegistry.connect(outsider).issueCertificate(CERT_ID_1, DOC_HASH_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "UnauthorizedInstitution");

      await institutionRegistry.disableInstitution(institution1.address);

      await expect(
        certificateRegistry.connect(institution1).issueCertificate(CERT_ID_2, DOC_HASH_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "UnauthorizedInstitution");
    });

    it("rejects zero certificate ID and zero document hash", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();

      await expect(
        certificateRegistry.connect(institution1).issueCertificate(ethers.ZeroHash, DOC_HASH_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "InvalidCertificateId");

      await expect(
        certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, ethers.ZeroHash),
      ).to.be.revertedWithCustomError(certificateRegistry, "InvalidDocumentHash");
    });

    it("rejects duplicate certificate IDs", async function () {
      const { certificateRegistry, institution1, institution2 } = await deployRegistries();

      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);

      await expect(
        certificateRegistry.connect(institution2).issueCertificate(CERT_ID_1, DOC_HASH_MODIFIED),
      ).to.be.revertedWithCustomError(certificateRegistry, "CertificateAlreadyExists");
    });
  });

  describe("Verification", function () {
    it("returns valid for matching certificate ID and hash", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();
      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);

      expect(await certificateRegistry.verifyCertificate(CERT_ID_1, DOC_HASH_1)).to.equal(true);

      const [status, issuer, issuedAt] = await certificateRegistry.getVerificationStatus(
        CERT_ID_1,
        DOC_HASH_1,
      );
      expect(status).to.equal(1n); // VerificationStatus.Valid
      expect(issuer).to.equal(institution1.address);
      expect(issuedAt).to.be.gt(0n);
    });

    it("returns not found / false for an unknown certificate ID", async function () {
      const { certificateRegistry } = await deployRegistries();

      expect(await certificateRegistry.verifyCertificate(UNKNOWN_CERT_ID, DOC_HASH_1)).to.equal(
        false,
      );

      const record = await certificateRegistry.getCertificate(UNKNOWN_CERT_ID);
      expect(record.exists).to.equal(false);

      const [status, issuer, issuedAt] = await certificateRegistry.getVerificationStatus(
        UNKNOWN_CERT_ID,
        DOC_HASH_1,
      );
      expect(status).to.equal(0n); // VerificationStatus.NotFound
      expect(issuer).to.equal(ethers.ZeroAddress);
      expect(issuedAt).to.equal(0n);
    });

    it("returns hash mismatch / false for a modified file hash", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();
      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);

      expect(
        await certificateRegistry.verifyCertificate(CERT_ID_1, DOC_HASH_MODIFIED),
      ).to.equal(false);

      const [status, issuer] = await certificateRegistry.getVerificationStatus(
        CERT_ID_1,
        DOC_HASH_MODIFIED,
      );
      expect(status).to.equal(2n); // VerificationStatus.HashMismatch
      expect(issuer).to.equal(institution1.address);
    });

    it("returns revoked / false for a revoked certificate even with matching hash", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();
      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);
      await certificateRegistry.connect(institution1).revokeCertificate(CERT_ID_1);

      expect(await certificateRegistry.verifyCertificate(CERT_ID_1, DOC_HASH_1)).to.equal(false);

      const [status, issuer] = await certificateRegistry.getVerificationStatus(
        CERT_ID_1,
        DOC_HASH_1,
      );
      expect(status).to.equal(3n); // VerificationStatus.Revoked
      expect(issuer).to.equal(institution1.address);
    });
  });

  describe("Revocation", function () {
    it("allows the original issuer to revoke its certificate and emits an event", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();
      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);

      await expect(certificateRegistry.connect(institution1).revokeCertificate(CERT_ID_1))
        .to.emit(certificateRegistry, "CertificateRevoked")
        .withArgs(CERT_ID_1, institution1.address);

      const record = await certificateRegistry.getCertificate(CERT_ID_1);
      expect(record.revoked).to.equal(true);
    });

    it("prevents another institution or non-institution from revoking", async function () {
      const { certificateRegistry, institution1, institution2, outsider } =
        await deployRegistries();
      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);

      await expect(
        certificateRegistry.connect(institution2).revokeCertificate(CERT_ID_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "NotOriginalIssuer");

      await expect(
        certificateRegistry.connect(outsider).revokeCertificate(CERT_ID_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "NotOriginalIssuer");
    });

    it("reverts when revoking an unknown certificate or revoking twice", async function () {
      const { certificateRegistry, institution1 } = await deployRegistries();

      await expect(
        certificateRegistry.connect(institution1).revokeCertificate(UNKNOWN_CERT_ID),
      ).to.be.revertedWithCustomError(certificateRegistry, "CertificateNotFound");

      await certificateRegistry.connect(institution1).issueCertificate(CERT_ID_1, DOC_HASH_1);
      await certificateRegistry.connect(institution1).revokeCertificate(CERT_ID_1);

      await expect(
        certificateRegistry.connect(institution1).revokeCertificate(CERT_ID_1),
      ).to.be.revertedWithCustomError(certificateRegistry, "CertificateAlreadyRevoked");
    });
  });
});
