import { Button, Container, Link, Typography } from "@mui/material"
import Grid from '@mui/material/Grid2';
import React from "react";
import { withBasePath } from "@radar/shared/util/links";
import { RadarCard } from "@radar/shared/ui/card";
import Image from 'next/image'


interface OuraPageProps {
  studyId: string
  guideUrl?: string
  videoUrl?: string
}

export function OuraPage({ guideUrl, videoUrl, studyId }: OuraPageProps) {
  const linkUrl = withBasePath('/api/connect/rsa?device=Oura&study=' + encodeURIComponent(studyId))
  return (
    <Container maxWidth="lg" disableGutters>
      <RadarCard>
        <Grid container spacing={2} padding={3} gap={2} rowGap={4}>
          <Grid size={12} textAlign={'left'}>
            <div>
              <Typography variant="h2">Connect your Oura Ring</Typography>
              <Typography variant="body1">
                Please read the three steps before you connect your Oura Ring account. 
              </Typography>
              <Typography>
                The first step will take you to Oura's website. For the second step <strong>you need to login to your Oura account.</strong> In the third step you will be asked to tick all the 3 boxes in the “Connect with Oura” screen.  
              </Typography>
              <Typography>
                {guideUrl && <>Read our <Link href={withBasePath(guideUrl)} target="_blank">Guide</Link>{videoUrl ? ' or view our ' : ''}</>}
                {videoUrl && <><Link href={withBasePath(videoUrl!)} target="_blank">Video</Link>{' for more detailed instructions on how to share your Oura data.'}</>}
              </Typography>
            </div>
          </Grid>

          <Grid size={{xs: 12, sm: 6}} textAlign={'left'}>
            <Typography variant="h3">Step 1: Click the "Link Oura" button</Typography>
            <Typography variant="body1">This will redirect you away from this page to Oura's website.</Typography>
          </Grid>
          <Grid size={{xs: 12, sm: 6}}>
            <Button component={Link} href={linkUrl} variant="contained" target='_blank' disabled={linkUrl == undefined}>Link Oura</Button>
          </Grid>


          <Grid size={{xs: 12, sm: 6}} textAlign={'left'}>
            <Typography variant="h3">Step 2: Log in</Typography>
            <Typography variant="body1">If you are not already logged in to your Oura account, you will be redirected to a sign in page. Please log in with your Oura account.</Typography>
          </Grid>
          <Grid size={{xs: 12, sm: 6}}>
            <Image 
                src={'/devices/oura/oura_login.png'}
                width={240}
                height={320}
                alt='An image showing the Oura login page'
                style={{borderRadius: 16, boxShadow: '0 4px 4px 0 rgba(0, 0, 0, 0.15)'}}
              />
          </Grid>

          <Grid size={{xs: 12, sm: 6}} textAlign={'left'}>
            <Typography variant="h3">Step 3: Select the data you want to share</Typography>
            <Typography variant="body1" mt={2}>Once you have logged in to your Oura account you will see a screen called “Connect with Oura”.  Tick the 3 boxes, and then click “Accept” at the bottom to share your wearable device data with the study.</Typography>
            <Typography variant="body1" fontStyle={'italic'} mt={2}>These 3 boxes capture wearable device data such as step count, heart rate, movement, and distance, which is needed for the study. Any information that we do not need will be deleted at the end of the study.</Typography>
            <Typography variant="body1" mt={2}>Once you have completed the 3 steps, you will receive a message that will ask you if you want to link another device or if you are done. Click done, if you are not linking any other device.</Typography>
            <Typography mt={2} variant="body1">If you have any questions about the information we ask for, please find our contact details at the bottom of the page.</Typography>
          </Grid>
          <Grid size={{xs: 12, sm: 6}}>
            {/* <Image 
                src={'/devices/oura/oura_scopes.png'}
                width={224}
                height={400}
                alt='An image showing the Oura OAuth Scope page'
                style={{borderRadius: 16, boxShadow: '0 4px 4px 0 rgba(0, 0, 0, 0.15)'}}
              /> */}
          </Grid>
        </Grid>
      </RadarCard>
    </Container>
  )
}