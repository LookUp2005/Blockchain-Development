
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { message: "Please log in first." },
        { status: 401 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: session.userId },
        data: { walletAddress: null },
      });

      await tx.walletChallenge.deleteMany({
        where: { userId: session.userId },
      });
    });

    return NextResponse.json({
      message: "Wallet unlinked successfully.",
    });
  } catch (error) {
    console.error("Wallet unlinking error:", error);

    return NextResponse.json(
      { message: "Unable to unlink wallet. Please try again." },
      { status: 500 }
    );
  }
}
