
import { NextResponse } from "next/server";
import { verifyMessage, getAddress, isAddress } from "ethers";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      address: inputAddress,
      nonce,
      signature,
    } = body;

    if (
      typeof inputAddress !== "string" ||
      !isAddress(inputAddress) ||
      typeof nonce !== "string" ||
      !/^[a-fA-F0-9]{64}$/.test(nonce) ||
      typeof signature !== "string" ||
      !/^0x[a-fA-F0-9]{130}$/.test(signature)
    ) {
      return NextResponse.json(
        { message: "Invalid wallet address, nonce or signature." },
        { status: 400 }
      );
    }

    const address = getAddress(inputAddress);

    const challenge = await prisma.walletChallenge.findUnique({
      where: { nonce },
    });

    if (
      !challenge ||
      challenge.userId !== session.userId ||
      challenge.address !== address ||
      challenge.usedAt !== null ||
      challenge.expiresAt <= new Date()
    ) {
      return NextResponse.json(
        { message: "Verification challenge expired or invalid. Please try again." },
        { status: 400 }
      );
    }

    const message = [
      "Family Savings Wallet Verification",
      "",
      `Wallet: ${address}`,
      `Nonce: ${challenge.nonce}`,
      "",
      "Sign this message to link your wallet to your account.",
      "This signature does not authorize any blockchain transaction.",
    ].join("\n");

    const recoveredAddress = getAddress(
      verifyMessage(message, signature)
    );

    if (recoveredAddress !== address) {
      return NextResponse.json(
        { message: "Wallet signature verification failed." },
        { status: 401 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedChallenge = await tx.walletChallenge.updateMany({
        where: {
          id: challenge.id,
          userId: session.userId,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (updatedChallenge.count !== 1) {
        throw new Error("CHALLENGE_ALREADY_USED");
      }

      const existingWallet = await tx.user.findUnique({
        where: { walletAddress: address },
      });

      if (
        existingWallet &&
        existingWallet.id !== session.userId
      ) {
        throw new Error("WALLET_ALREADY_LINKED");
      }

      return tx.user.update({
        where: { id: session.userId },
        data: { walletAddress: address },
        select: {
          id: true,
          name: true,
          email: true,
          walletAddress: true,
        },
      });
    });

    return NextResponse.json({
      message: "Wallet linked successfully!",
      user: result,
    });
  } catch (error) {
    if (error.message === "WALLET_ALREADY_LINKED") {
      return NextResponse.json(
        { message: "This wallet is already linked to another account." },
        { status: 409 }
      );
    }

    if (error.message === "CHALLENGE_ALREADY_USED") {
      return NextResponse.json(
        { message: "This verification challenge has already been used. Please try again." },
        { status: 400 }
      );
    }

    if (error.code === "P2002") {
      return NextResponse.json(
        { message: "This wallet is already linked to another account." },
        { status: 409 }
      );
    }

    console.error("Wallet linking error:", error);

    return NextResponse.json(
      { message: "Unable to link wallet. Please try again." },
      { status: 500 }
    );
  }
}
