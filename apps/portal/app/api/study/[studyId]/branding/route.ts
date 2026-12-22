import { NextRequest, NextResponse } from "next/server"
import ProtocolRepository from "@/lib/study/protocol/repository"
import { resolveResourceUrl } from "@/lib/util/resources"

const STUDY_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

/**
 * Public branding for a study (name, logo, favicon, colours), used by the auth
 * app to style its sign-in pages. Unknown studies get a 404, not the default
 * study: the auth app must not show a name taken from the URL.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  const { studyId } = await params
  if (!STUDY_ID.test(studyId)) {
    return NextResponse.json({ error: "Unknown study" }, { status: 404 })
  }

  const protocol = await new ProtocolRepository().getExistingStudyProtocol(studyId)
  if (!protocol) {
    return NextResponse.json({ error: "Unknown study" }, { status: 404 })
  }

  const ui = protocol.studyUiConfig
  const theme = ui?.materialTheme ?? {}
  return NextResponse.json(
    {
      studyId: protocol.studyId ?? studyId,
      name: protocol.name,
      logoSrc: ui?.navbar?.logoSrc ? resolveResourceUrl(ui.navbar.logoSrc) : undefined,
      faviconSrc: ui?.faviconSrc ? resolveResourceUrl(ui.faviconSrc) : undefined,
      // Colours, shape and fonts only; see createStudyTheme
      theme: { palette: theme.palette, shape: theme.shape, typography: theme.typography },
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  )
}
