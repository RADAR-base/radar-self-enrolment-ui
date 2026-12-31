import { NextRequest } from "next/server"
import { handleOry } from "@/lib/oryRoutes"

type Ctx = { params: Promise<{ path: string[] }> }

export async function GET(request: NextRequest, { params }: Ctx) {
  return handleOry("GET", (await params).path.join("/"), request)
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return handleOry("POST", (await params).path.join("/"), request)
}
