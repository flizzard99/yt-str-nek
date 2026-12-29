import { NextResponse } from "next/server"
import { ADMIN_ROLES, hasRole } from "@/lib/auth"
import { PANEL_ROLES, requireRoles } from "@/lib/authorize"
import { deleteSound, getSoundOwner } from "@/lib/sounds"

type Params = { params: Promise<{ id: string }> }

/**
 * Quita un clip de la botonera. Lo puede hacer un admin o quien lo subió.
 */
export async function DELETE(_req: Request, { params }: Params) {
  const guard = await requireRoles(PANEL_ROLES)
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const { id } = await params
  const owner = await getSoundOwner(id)
  if (!owner) {
    return NextResponse.json({ error: "Ese clip ya no existe" }, { status: 404 })
  }

  const isOwner = owner.uploadedById === session.id
  if (!isOwner && !hasRole(session, ADMIN_ROLES)) {
    return NextResponse.json(
      { error: "Solo puede borrar el clip quien lo subió o un admin" },
      { status: 403 }
    )
  }

  await deleteSound(id)
  return NextResponse.json({ ok: true })
}
