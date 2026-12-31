import { PageRepository, createPageRepository } from "@/lib/study/siteContent/repository";
import { BlockPage } from "@/_ui/components/blocks/blockPage";
import ProtocolRepository, { StudyProtocolRepository } from "@/lib/study/protocol/repository";
import { getProjectStatus } from "@/lib/study/projectStatus";
import { notFound } from "next/navigation";

export const dynamicParams = true

export async function generateStaticParams() {
  const registery: StudyProtocolRepository = new ProtocolRepository()
  const studies = registery.getStudies()
  return (await studies).map((id) => Object({studyId: id}))
}

export default async function Page(props: { params: Promise<{ studyId: string }> }) {
  const params = await props.params;

  // Only a study the backend says doesn't exist is "not found"; during an outage the page still shows
  const projectResult = await getProjectStatus(params.studyId)
  if (projectResult.status === 'not_found') {
    notFound()
  }

  var pageRegistry: PageRepository = createPageRepository()
  const pageContent = await pageRegistry.getLandingPage(params.studyId)
  return (
    <main>
      <BlockPage blockParams={pageContent.blocks} ></BlockPage>
    </main>
  )
}