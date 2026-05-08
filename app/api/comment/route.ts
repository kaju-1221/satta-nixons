import { NextResponse, type NextRequest } from "next/server";
import { generateGameComment, type CommentInput } from "@/lib/ai/generate-comment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CommentInput;
    const comment = await generateGameComment(body);
    return NextResponse.json({ ok: true, comment });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
