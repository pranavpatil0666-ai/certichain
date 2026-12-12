import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("InstitutionRegistry", function () {
  async function deployRegistry() {
    const [admin, institution1, institution2, nonAdmin] = await ethers.getSigners();
    const registry = await ethers.deployContract("InstitutionRegistry");
    await registry.waitForDeployment();
    return { registry, admin, institution1, institution2, nonAdmin };
  }

  it("deploys with the expected administrator", async function () {
    const { registry, admin } = await deployRegistry();
    expect(await registry.admin()).to.equal(admin.address);
  });

  it("allows administrator to authorize an institution and emits an event", async function () {
    const { registry, institution1 } = await deployRegistry();

    await expect(registry.authorizeInstitution(institution1.address))
      .to.emit(registry, "InstitutionAuthorized")
      .withArgs(institution1.address);

    expect(await registry.isAuthorizedInstitution(institution1.address)).to.equal(true);
  });

  it("rejects authorization from a non-admin", async function () {
    const { registry, institution1, nonAdmin } = await deployRegistry();

    await expect(
      registry.connect(nonAdmin).authorizeInstitution(institution1.address),
    ).to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("rejects the zero address on authorize and disable", async function () {
    const { registry } = await deployRegistry();

    await expect(
      registry.authorizeInstitution(ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(registry, "ZeroAddress");

    await expect(
      registry.disableInstitution(ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(registry, "ZeroAddress");
  });

  it("rejects authorizing an already authorized institution", async function () {
    const { registry, institution1 } = await deployRegistry();
    await registry.authorizeInstitution(institution1.address);

    await expect(
      registry.authorizeInstitution(institution1.address),
    ).to.be.revertedWithCustomError(registry, "InstitutionAlreadyAuthorized");
  });

  it("allows administrator to disable an institution and emits an event", async function () {
    const { registry, institution1 } = await deployRegistry();
    await registry.authorizeInstitution(institution1.address);

    await expect(registry.disableInstitution(institution1.address))
      .to.emit(registry, "InstitutionDisabled")
      .withArgs(institution1.address);

    expect(await registry.isAuthorizedInstitution(institution1.address)).to.equal(false);
  });

  it("rejects disabling from a non-admin or for an unauthorized institution", async function () {
    const { registry, institution1, institution2, nonAdmin } = await deployRegistry();
    await registry.authorizeInstitution(institution1.address);

    await expect(
      registry.connect(nonAdmin).disableInstitution(institution1.address),
    ).to.be.revertedWithCustomError(registry, "NotAdmin");

    await expect(
      registry.disableInstitution(institution2.address),
    ).to.be.revertedWithCustomError(registry, "InstitutionNotAuthorized");
  });

  it("allows reauthorization after an institution has been disabled", async function () {
    const { registry, institution1 } = await deployRegistry();
    await registry.authorizeInstitution(institution1.address);
    await registry.disableInstitution(institution1.address);
    expect(await registry.isAuthorizedInstitution(institution1.address)).to.equal(false);

    await expect(registry.authorizeInstitution(institution1.address))
      .to.emit(registry, "InstitutionAuthorized")
      .withArgs(institution1.address);

    expect(await registry.isAuthorizedInstitution(institution1.address)).to.equal(true);
  });
});
