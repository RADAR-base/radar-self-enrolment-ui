"use client"
import { Button } from "@mui/material"
import { useParams } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"
import { StatusPage } from "@/_ui/components/base/statusPage"

/** Errors in a study's pages, shown with the study's navbar and footer. */
export default function StudyError({ error, reset }: { error: Error & { digest?: string }, reset: () => void }) {
  const { studyId } = useParams<{ studyId: string }>()
  return (
    <StatusPage
      title="Something went wrong"
      message="This page couldn't be loaded. It's usually temporary, so please try again in a moment. If it keeps happening, contact the study team."
      reference={error.digest}
    >
      <Button variant="contained" size="large" onClick={reset}>Try again</Button>
      <Button variant="outlined" size="large" href={withBasePath(`/${encodeURIComponent(studyId)}`)}>Go to the study home page</Button>
    </StatusPage>
  )
}
