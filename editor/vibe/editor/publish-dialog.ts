/**
 * @fileoverview Editor Direct Publishing modal dialog (GitHub / GitHub Pages &
 * Cloudflare Pages Direct Upload) with deployment status and error history.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { buildSiteArchive } from '../site-export'
import {
  connectCloudflarePages,
  createGitHubRepo,
  getProviderConnections,
  getPublishTarget,
  listDeployments,
  listGitHubTargets,
  publishSiteBundle,
  savePublishTarget,
  zipBytesToPublishFiles,
} from '../publish-client'
import { element } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

export interface PublishDialogHost {
  ui: DialogUi
  editor: Editor
  getProjectId: () => string
  getProjectName: () => string
}

/** Opens the Direct Publish dialog for a cloud-backed site. */
export async function openPublishDialog(host: PublishDialogHost): Promise<void> {
  const projectId = host.getProjectId()
  const body = host.ui.openDialog('Publish website')
  body.append(element('p', 'Loading publishing targets and connections…'))

  try {
    const [connections, targetState, history] = await Promise.all([
      getProviderConnections(),
      getPublishTarget(projectId),
      listDeployments(projectId),
    ])

    body.replaceChildren()
    body.append(element('p', 'Publish directly to GitHub / GitHub Pages or Cloudflare Pages (free tiers). CMS drafts and editable project JSON are automatically excluded.'))

    if (!targetState.canPublish) {
      body.append(element('p', 'You do not have publish permission for this site. Ask the site or organization owner for Publish access.'))
      return
    }

    const providerLabel = element('label', 'Hosting provider')
    const providerSelect = element('select')
    const ghOpt = element('option', 'GitHub / GitHub Pages')
    ghOpt.value = 'github'
    const cfOpt = element('option', 'Cloudflare Pages (Direct Upload)')
    cfOpt.value = 'cloudflare'
    providerSelect.append(ghOpt, cfOpt)
    providerSelect.value = targetState.target?.provider || 'github'
    providerLabel.append(providerSelect)

    const configArea = element('div')
    const deployStatus = element('p')

    const renderProviderForm = async () => {
      configArea.replaceChildren()
      const provider = providerSelect.value === 'cloudflare' ? 'cloudflare' : 'github'

      if (provider === 'github') {
        if (!connections.github.connected) {
          configArea.append(element('p', 'Connect your GitHub account to publish to personal or GitHub Organization repositories.'))
          const connectLink = element('a', 'Connect GitHub for Publishing', 'primary')
          connectLink.href = '/api/auth/github/start?purpose=publish'
          connectLink.style.display = 'inline-block'
          connectLink.style.padding = '10px 16px'
          connectLink.style.textDecoration = 'none'
          configArea.append(connectLink)
          return
        }

        const form = element('form')
        const ownerField = host.ui.field('GitHub user or Organization', targetState.target?.owner || connections.github.accountLabel || '')
        ownerField.input.required = true
        const repoField = host.ui.field('Repository name', targetState.target?.repo || '')
        repoField.input.required = true
        const branchField = host.ui.field('Branch', targetState.target?.branch || 'main')
        branchField.input.required = true
        const domainField = host.ui.field('Custom domain (optional)', targetState.target?.customDomain || '')

        // Try populating existing repos/orgs picker in background
        const repoSelectLabel = element('label', 'Or pick an existing repository (personal & GitHub Orgs)')
        const repoSelect = element('select')
        const placeholder = element('option', 'Loading repositories…')
        placeholder.value = ''
        repoSelect.append(placeholder)
        repoSelectLabel.append(repoSelect)
        void listGitHubTargets().then(data => {
          repoSelect.replaceChildren()
          const def = element('option', `Choose repository (${data.repositories.length} found)`)
          def.value = ''
          repoSelect.append(def)
          data.repositories.forEach(r => {
            const opt = element('option', `${r.fullName} (${r.defaultBranch})`)
            opt.value = `${r.owner}|${r.name}|${r.defaultBranch}`
            repoSelect.append(opt)
          })
          repoSelect.onchange = () => {
            const parts = repoSelect.value.split('|')
            if (parts.length === 3) {
              ownerField.input.value = parts[0]!
              repoField.input.value = parts[1]!
              branchField.input.value = parts[2]!
            }
          }
        }).catch(() => {
          placeholder.textContent = 'Enter owner & repository manually below'
        })

        const actions = element('div', undefined, 'dialog-actions')
        const createRepoBtn = host.ui.button('Create new repo', async () => {
          const name = repoField.input.value.trim()
          if (!name) throw new Error('Enter a repository name first.')
          const res = await createGitHubRepo({ name, org: ownerField.input.value.trim() || undefined, private: false })
          ownerField.input.value = res.repository.owner
          repoField.input.value = res.repository.name
          branchField.input.value = res.repository.defaultBranch
          host.ui.notify(`Created GitHub repository ${res.repository.fullName}.`)
        })
        const publishBtn = element('button', 'Save target & publish now', 'primary')
        publishBtn.type = 'submit'
        actions.append(createRepoBtn, publishBtn)

        form.append(repoSelectLabel, ownerField.wrapper, repoField.wrapper, branchField.wrapper, domainField.wrapper, actions)
        form.addEventListener('submit', async event => {
          event.preventDefault()
          publishBtn.disabled = true
          deployStatus.textContent = 'Building static site and pushing to GitHub…'
          try {
            await savePublishTarget(projectId, {
              provider: 'github',
              owner: ownerField.input.value.trim(),
              repo: repoField.input.value.trim(),
              branch: branchField.input.value.trim(),
              customDomain: domainField.input.value.trim(),
            })
            const zipBytes = await buildSiteArchive(host.editor, host.getProjectName())
            const files = await zipBytesToPublishFiles(zipBytes)
            const res = await publishSiteBundle(projectId, files)
            deployStatus.textContent = `Published live! Commit ${res.deployment.commitSha.slice(0, 7)} → ${res.deployment.url}`
            host.ui.notify('Website published to GitHub!')
          } catch (error) {
            deployStatus.textContent = error instanceof Error ? `Publish failed: ${error.message}` : 'Publish failed.'
            host.ui.report(error)
          } finally {
            publishBtn.disabled = false
          }
        })
        configArea.append(form)
      } else {
        if (!connections.cloudflare.connected) {
          const cfForm = element('form')
          const accField = host.ui.field('Cloudflare Account ID (32 hex chars)', '')
          accField.input.required = true
          const tokField = host.ui.field('Scoped API Token (Cloudflare Pages: Edit)', '')
          tokField.input.type = 'password'
          tokField.input.required = true
          const connectBtn = element('button', 'Connect Cloudflare Pages', 'primary')
          connectBtn.type = 'submit'
          cfForm.append(accField.wrapper, tokField.wrapper, connectBtn)
          cfForm.addEventListener('submit', async event => {
            event.preventDefault()
            try {
              await connectCloudflarePages(accField.input.value, tokField.input.value)
              host.ui.notify('Cloudflare Pages connected.')
              await openPublishDialog(host)
            } catch (error) {
              host.ui.report(error)
            }
          })
          configArea.append(cfForm)
          return
        }

        const form = element('form')
        const projField = host.ui.field('Cloudflare Pages project name (lowercase)', targetState.target?.project || '')
        projField.input.required = true
        const domainField = host.ui.field('Custom domain (optional)', targetState.target?.customDomain || '')
        const publishBtn = element('button', 'Save target & publish to Cloudflare Pages', 'primary')
        publishBtn.type = 'submit'
        form.append(projField.wrapper, domainField.wrapper, publishBtn)
        form.addEventListener('submit', async event => {
          event.preventDefault()
          publishBtn.disabled = true
          deployStatus.textContent = 'Building static site and uploading to Cloudflare Pages…'
          try {
            await savePublishTarget(projectId, {
              provider: 'cloudflare',
              project: projField.input.value.trim(),
              customDomain: domainField.input.value.trim(),
            })
            const zipBytes = await buildSiteArchive(host.editor, host.getProjectName())
            const files = await zipBytesToPublishFiles(zipBytes)
            const res = await publishSiteBundle(projectId, files)
            deployStatus.textContent = `Published live! → ${res.deployment.url}`
            host.ui.notify('Website published to Cloudflare Pages!')
          } catch (error) {
            deployStatus.textContent = error instanceof Error ? `Publish failed: ${error.message}` : 'Publish failed.'
            host.ui.report(error)
          } finally {
            publishBtn.disabled = false
          }
        })
        configArea.append(form)
      }
    }

    providerSelect.onchange = () => { void renderProviderForm() }
    body.append(providerLabel, configArea, deployStatus)
    await renderProviderForm()

    if (history.deployments.length) {
      body.append(element('h3', 'Recent deployments'))
      for (const dep of history.deployments.slice(0, 6)) {
        const row = element('div', undefined, 'collab-member-row')
        const info = element('div')
        const title = `${dep.provider.toUpperCase()} · ${dep.status.toUpperCase()}${dep.commitSha ? ` (${dep.commitSha.slice(0, 7)})` : ''}`
        const detail = dep.status === 'failed'
          ? dep.errorMessage || 'Deployment failed'
          : `${dep.url || 'Deployed'} · ${new Date(dep.createdAt * 1000).toLocaleString()}`
        info.append(element('strong', title), element('small', detail))
        row.append(info)
        if (dep.status === 'live' && dep.url) {
          const visit = element('a', 'Open')
          visit.href = dep.url
          visit.target = '_blank'
          visit.rel = 'noopener noreferrer'
          row.append(visit)
        }
        body.append(row)
      }
    }
  } catch (error) {
    host.ui.report(error)
  }
}
