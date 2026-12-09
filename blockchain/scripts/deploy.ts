import hre from "hardhat";

async function main() {
  const { ethers } = await hre.network.create();

  const savingsGroup = await ethers.deployContract("SavingsGroup");

  await savingsGroup.waitForDeployment();

  const contractAddress = await savingsGroup.getAddress();

  console.log("SavingsGroup deployed successfully!");
  console.log("Contract address:", contractAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});