import { NextResponse } from "next/server";
import { getAddress, isAddress } from "ethers";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

const MAX_ADDRESSES = 100;

// POST /api/members/names  { addresses: ["0x..", ...] }
// Returns the display names of registered users whose linked wallet is in
// the list, so the UI can show "Alice" instead of "0x71C…a3F".
// Only names are returned — never emails or other account data.
export async function POST(request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json({ message: "Not logged in." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const input = body?.addresses;

    if (!Array.isArray(input) || input.length > MAX_ADDRESSES) {
      return NextResponse.json(
        { message: `Send an "addresses" array (max ${MAX_ADDRESSES}).` },
        { status: 400 }
      );
    }

    // Wallets are stored checksummed (see /api/wallet/link)
    const addresses = [
      ...new Set(
        input
          .filter((a) => typeof a === "string" && isAddress(a))
          .map((a) => getAddress(a))
      ),
    ];

    if (addresses.length === 0) {
      return NextResponse.json({ names: {} });
    }

    const users = await prisma.user.findMany({
      where: { walletAddress: { in: addresses } },
      select: { name: true, walletAddress: true },
    });

    const names = Object.fromEntries(
      users.map((u) => [u.walletAddress.toLowerCase(), u.name])
    );

    return NextResponse.json({ names });
  } catch (error) {
    console.error("Member name lookup error:", error);

    return NextResponse.json(
      { message: "Unable to look up member names." },
      { status: 500 }
    );
  }
}
