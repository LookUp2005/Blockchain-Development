import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getAddress, isAddress } from "ethers";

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
    const inputAddress = body.address;

    if (
      typeof inputAddress !== "string" ||
      !isAddress(inputAddress)
    ) {
      return NextResponse.json(
        { message: "Invalid wallet address." },
        { status: 400 }
      );
    }

    const address = getAddress(inputAddress);

    const existingWallet = await prisma.user.findUnique({
      where: { walletAddress: address },
    });

    if (
      existingWallet &&
      existingWallet.id !== session.userId
    ) {
      return NextResponse.json(
        { message: "This wallet is already linked to another account." },
        { status: 409 }
      );
    }

    const nonce = randomBytes(32).toString("hex");

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.walletChallenge.create({
      data: {
        nonce,
        userId: session.userId,
        address,
        expiresAt,
      },
    });

    const message = [
      "Family Savings Wallet Verification",
      "",
      `Wallet: ${address}`,
      `Nonce: ${nonce}`,
      "",
      "Sign this message to link your wallet to your account.",
      "This signature does not authorize any blockchain transaction.",
    ].join("\n");

    return NextResponse.json({
      message,
      nonce,
      expiresAt,
    });
  } catch (error) {
    console.error("Wallet challenge error:", error);

    return NextResponse.json(
      { message: "Unable to create wallet verification challenge." },
      { status: 500 }
    );
  }
}