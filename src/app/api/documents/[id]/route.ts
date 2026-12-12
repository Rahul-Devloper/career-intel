import { z } from "zod";
import { getPool } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = z.uuid({ message: "Invalid document id" }).parse((await params).id);
    // chunks are removed by ON DELETE CASCADE
    const { rowCount } = await getPool().query("DELETE FROM documents WHERE id = $1", [id]);
    if (!rowCount) throw new AppError("Document not found", 404);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err, "documents.delete");
  }
}
