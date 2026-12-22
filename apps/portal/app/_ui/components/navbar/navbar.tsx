"use client"
import React, { useContext, useEffect, useState } from 'react'
import Image from 'next/image'
import NextLink from 'next/link'

import { AppBar, Box, Button, Container, Divider, IconButton, Link, Menu, MenuItem, Toolbar, Typography, useMediaQuery, useTheme } from '@mui/material'
import MenuIcon from '@mui/icons-material/Menu';
import { withBasePath } from '@radar/shared/util/links'
import { AccountButton, AccountMenuItemsFragment } from './accountButton'
import { resolveResourceUrl } from '@/lib/util/resources'
import { ProtocolContext } from '@/lib/study/protocol/provider.client'
import { ParticipantContext } from '@radar/shared/auth/provider.client'
import { useRouter } from 'next/navigation'
import NextButton from '@radar/shared/ui/nextButton'


interface MenuProps {
  links?: {text: string, href: string}[]
  loggedIn: boolean,
  studyId?: string
}

function SmallMenu(props: MenuProps) {
  const resolveHref = (link: {text: string, href: string}): string => {
    const href = link.href ?? ''
    const studyId = props.studyId
    if (!studyId) return href
    // External
    if (/^\w+:/.test(href)) return href
    // Home link normalization
    if (link.text?.toLowerCase() === 'home' || href === '/' || href === '') {
      return `/${studyId}`
    }
    // Already study-scoped
    if (href === `/${studyId}` || href.startsWith(`/${studyId}/`)) return href
    // Normalize relative
    if (href.startsWith('/')) return `/${studyId}${href}`
    return `/${studyId}/${href}`
  }
  const [anchorElNav, setAnchorElNav] = React.useState<null | HTMLElement>(null);
  const handleOpenNavMenu = (event: React.MouseEvent<HTMLElement>) => setAnchorElNav(event.currentTarget);
  const handleCloseNavMenu = () => setAnchorElNav(null);
  const router = useRouter()
  return (
    <Box flexGrow={1}
         flexDirection='row'
         alignItems='center'
         justifyContent='flex-end'
         display='flex'>
      {(props.loggedIn && props.studyId) && <NextButton href={`/${props.studyId}/portal`}>Tasks</NextButton>}
      <AccountButton />
      
      <IconButton
        size="large"
        aria-label="account of current user"
        aria-controls="menu-appbar"
        aria-haspopup="true"
        onClick={handleOpenNavMenu}
        color="inherit">
        <MenuIcon />
      </IconButton>
      <Menu
        id="menu-appbar"
        anchorEl={anchorElNav}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right',
        }}
        keepMounted
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        open={Boolean(anchorElNav)}
        onClose={handleCloseNavMenu}>
        {props.links?.map((link, i) => (
          <MenuItem
            onClick={() => {
                handleCloseNavMenu()
                router.push(withBasePath(resolveHref(link)))
              }
            }
            key={i}>
              {link.text}
          </MenuItem>
        ))}
        {(props.loggedIn && props.studyId) && 
        <MenuItem
          onClick={() => {
              handleCloseNavMenu()
              router.push(withBasePath(`/${props.studyId}/portal`))
            }
        }>
          <Typography color='primary'>Tasks</Typography>
        </MenuItem>
        }
        <Divider />
        <AccountMenuItemsFragment />
      </Menu>
    </Box>
  )
}

function LargeMenu(props: MenuProps) {
  const resolveHref = (link: {text: string, href: string}): string => {
    const href = link.href ?? ''
    const studyId = props.studyId
    if (!studyId) return href
    if (/^\w+:/.test(href)) return href
    if (link.text?.toLowerCase() === 'home' || href === '/' || href === '') {
      return `/${studyId}`
    }
    if (href === `/${studyId}` || href.startsWith(`/${studyId}/`)) return href
    if (href.startsWith('/')) return `/${studyId}${href}`
    return `/${studyId}/${href}`
  }
  return (
    <Box flexGrow={1} flexDirection='row' alignItems='center' justifyContent='flex-end'
         gap={2} display='flex'>
      {props.links?.map((link, i) => <NextButton href={resolveHref(link)} key={i}>{link.text}</NextButton>)}
      {(props.loggedIn && props.studyId) && <NextButton href={`/${props.studyId}/portal`}>Tasks</NextButton>}
      <AccountButton />
    </Box>
  )
}

interface NavBarProps {
  title?: string;
  logo_src?: string;
  bgcolor?: string;
  color?: string;
  links?: {text: string, href: string}[];
};

function NavBar(props: NavBarProps) {
  const theme = useTheme();
  const matches = useMediaQuery(theme.breakpoints.down('sm'), {defaultMatches: true});
  const participant = useContext(ParticipantContext);
  const study = useContext(ProtocolContext)
  const router = useRouter()
  const onLogoClick = () => {
    router.push(withBasePath(`/${study.studyId}`))
  }
  return (
  <AppBar color='inherit' sx={{'overflowX': 'auto'}} position='sticky'>
    <Container maxWidth='lg' sx={{padding: 2}}> 
      <Toolbar variant='dense' disableGutters>
        <Box  flexGrow={1}          // Large & small title
              display={'flex'}
              flexDirection='row'
              justifyContent='flex-start'
              alignItems='center'
              gap={2}
              paddingRight={4}>
          <Box onClick={onLogoClick} style={{cursor: 'pointer'}} display={'flex'}
               flexDirection={'row'} flexWrap={'nowrap'}
               alignItems={'center'} gap={1}>
            {props.logo_src &&
              <Box height={"3rem"}>
                <img src={resolveResourceUrl(props.logo_src)}
                    alt='Study logo' height={"100%"}>
                </img>
              </Box>
            }
            <Typography display={{'xs': 'none', 'md': 'block'}} variant="h1" align="center" style={{userSelect: 'none'}}>
              {props.title}
            </Typography>
          </Box>
        </Box>
        {matches ? <SmallMenu links={props.links} loggedIn={participant?.loggedIn ?? false} studyId={study.studyId} /> : <LargeMenu links={props.links} loggedIn={participant?.loggedIn ?? false} studyId={study.studyId} />}
      </Toolbar>
    </Container>
    <Divider style={{width: '100%', paddingLeft: 0}}/>
  </AppBar>
)}

export default NavBar;