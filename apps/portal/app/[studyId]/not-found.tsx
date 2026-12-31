"use client"
import { Button } from "@mui/material"
import { useParams } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"
import { BackButton, StatusPage } from "@/_ui/components/base/statusPage"

/** A missing page within a study's site, shown with the study's navbar and footer. */
export default function StudyNotFound() {
  const { studyId } = useParams<{ studyId: string }>()
  return (
    <StatusPage title="Page not found" message="This page isn't part of the study's website, or it has moved.">
      <Button variant="contained" size="large" href={withBasePath(`/${encodeURIComponent(studyId)}`)}>Go to the study home page</Button>
      <BackButton />
    </StatusPage>
  )
}
