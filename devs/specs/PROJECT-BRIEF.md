# Silex Vibe | Complete Project Development Instructions (Historical Baseline)

> [!NOTE]
> **Historical Document (2026-11-29):** Preserved for provenance and historical context. The active project direction, core stabilization scope, and realistic 6–12+ month schedule are now governed by [`AGENTS.md`](../../AGENTS.md), [`devs/specs/ROADMAP.md`](ROADMAP.md), and [`devs/specs/DEVELOPMENT_STATUS.md`](DEVELOPMENT_STATUS.md).

## 1. Project overview

Develop **Silex Vibe**, a free, open-source, self-hostable website builder based on a fork of Silex V3.

The objective is to combine the professional capabilities of Webflow with the simplicity and intuitive website-building experience of Wix, following a similar open-source philosophy to Penpot as an alternative to Figma.

Upstream resources:
- https://www.silex.me
- https://v3.silex.me
- https://github.com/silexlabs/Silex
- https://docs.silex.me

Silex Vibe must be suitable for everyone, from individuals who have never built a website to experienced web designers and developers.

The platform will be publicly accessible but initially operate through an invite-only beta program to manage infrastructure usage.

### Core principles

- Free and open-source.
- No subscriptions or paywalled editor features.
- Mobile-first and fully responsive.
- Extremely fast and lightweight.
- Secure by design.
- Stable and reliable.
- Intuitive for beginners.
- Powerful enough for advanced developers.
- No vendor lock-in.
- Direct website publishing.
- No AI features.

### Development priorities, in order

1. Security and user privacy.
2. Stability and prevention of data loss.
3. Functional WYSIWYG website editing.
4. Performance and resource optimization.
5. Responsive and intuitive user experience.
6. Authentication and project management.
7. Direct website publishing.
8. Administrative controls.
9. Advanced website-building features.

Do not sacrifice security, stability or functionality for visual appearance.

## 2. Repository and licensing

Create a GitHub fork named `Silex-Vibe` under my GitHub account, preferably Asensado/Silex-Vibe.

Use the existing Silex AGPLv3 license.

- Preserve all required upstream copyright notices and attribution.
- Allow anyone to use, modify, distribute and commercially use the software under the license terms.
- Do not create a custom license or add incompatible restrictions.
- Provide corresponding source code to users as required by AGPLv3.
- Clearly distinguish Silex Vibe from the original Silex project.
- Maintain upstream compatibility where practical.

Establish version 0.1.0 as the initial development release.

Maintain:
- README.md
- CHANGELOG.md
- LICENSE
- SECURITY.md
- CONTRIBUTING.md
- Development documentation
- Deployment documentation
- Architecture documentation
- GitHub issues and milestones

Inspect the upstream repository thoroughly before making architectural decisions.

## 3. Research and initial groundwork

Before beginning major modifications:

- Inspect Silex V3's existing source code, architecture, dependencies and documentation.
- Identify existing functionality that can be retained.
- Compare Silex V3 with current versions of Webflow and Wix.
- Identify missing features, usability problems and technical limitations.
- Review existing upstream GitHub issues for known bugs.
- Audit dependencies and potential security vulnerabilities.
- Build and test the original application to establish a baseline.
- Investigate compatibility with Cloudflare's free-tier infrastructure.
- Establish measurable performance benchmarks.

Do not unnecessarily replace functional upstream components or rewrite the entire application.

After completing the initial inspection, proceed directly with implementation rather than stopping at a research report.

## 4. User interface and visual identity

Completely modernize the existing Silex interface.

Take inspiration from:
- Webflow for professional editing capabilities.
- Wix for intuitive interactions and beginner accessibility.
- Penpot for open-source design philosophy.
- Modern native applications for responsiveness and consistency.

Do not directly copy proprietary assets, branding or exact interface designs.

### Editor interface

Create a professional editing workspace featuring:

- Left sidebar for elements, pages, layers, components and assets.
- Central interactive WYSIWYG canvas.
- Right sidebar for styling, layout and element properties.
- Top toolbar for breakpoints, saving, previewing, undo, redo and publishing.
- Resizable and collapsible panels.
- Context menus.
- Keyboard shortcuts.
- Searchable elements and settings.
- Clear selection and insertion indicators.
- Breadcrumb navigation for nested elements.
- Integrated help and contextual explanations.
- Native light and dark modes.

The interface should feel polished and modern without excessive animations, gradients, rounded containers or unnecessary decorative elements.

Every visible functional control must work. Do not introduce placeholder buttons, fabricated deployment statuses or simulated functionality.

## 5. Mobile-first and responsive design

The entire platform must be designed mobile-first, including the editor, authentication pages, dashboard, project settings and administration console.

Responsiveness must apply to both the platform itself and websites created using it.

Support:
- iPhones and Android smartphones.
- Tablets and iPads.
- Laptops and desktop computers.
- Touchscreens, trackpads and mice.
- iOS Safari.
- Android Chrome.
- Firefox.
- Microsoft Edge.
- Chromium-based browsers.
- Desktop Safari.

### Mobile editor requirements

- Touch-compatible drag-and-drop.
- Touch-friendly selection and resizing handles.
- Collapsible editing panels.
- Bottom sheets or suitable mobile property panels.
- Intuitive navigation between editing tools.
- Pinch-to-zoom and canvas navigation where practical.
- Accessible touch targets.
- Alternative controls for operations that are difficult to perform through touch.
- No unintended horizontal overflow.
- No reliance on hover-only functionality.

Do not simply shrink the desktop interface to fit a phone.

Users should be able to create, edit, save and publish websites directly from their mobile devices.

## 6. Beginner and advanced editing experiences

Combine the simplicity of Wix with the complexity and flexibility of Webflow.

Consider implementing two interchangeable editing experiences that use the same underlying project format.

### Guided mode

Designed for beginners.

- Drag-and-drop ready-made sections.
- Website templates.
- Prebuilt navigation bars, hero sections, galleries, cards, contact forms and footers.
- Simple styling controls.
- Automatic responsive layout suggestions without AI.
- Easy spacing and alignment tools.
- Helpful contextual explanations.
- Visual snapping and alignment guides.
- Intuitive element resizing.
- Section duplication and rearrangement.
- Guided website creation and publishing.

### Advanced mode

Designed for experienced designers and developers.

- Complete CSS styling controls.
- CSS Grid and Flexbox.
- Responsive breakpoint management.
- CSS classes and selectors.
- CSS variables.
- Component properties and variants.
- Advanced positioning.
- Custom HTML, CSS and JavaScript.
- Interactions and animations.
- Detailed DOM hierarchy.
- Developer-oriented inspection tools.

Users must be able to switch between modes without losing project data or functionality.

Neither mode should require payment.

Evaluate whether separate modes or progressively disclosed advanced controls provide the best implementation.

## 7. WYSIWYG website editor

The functional website editor is one of the most important aspects of the entire project.

Retain and improve the existing GrapesJS-based editing engine wherever practical.

Do not rebuild stable upstream functionality without a demonstrated reason.

### Essential editing capabilities

- True WYSIWYG editing.
- Drag-and-drop elements.
- Drag-and-drop nested containers.
- Element selection and multi-selection.
- Element movement, duplication and deletion.
- Element reordering and nesting.
- Direct inline text editing.
- Visual resizing.
- Alignment guides.
- Safe snapping behavior.
- Copy and paste.
- Undo and redo.
- Element locking and hiding.
- Layer management.
- Searchable element hierarchy.
- Custom element names.
- Context menus.
- Keyboard shortcuts.

### Layout and styling

- CSS Flexbox.
- CSS Grid.
- Block and inline layouts.
- Width and height.
- Minimum and maximum dimensions.
- Margins and padding.
- Positioning and alignment.
- Relative and absolute positioning.
- Sticky and fixed positioning.
- Overflow controls.
- Typography and font management.
- Line height and letter spacing.
- Colors and gradients.
- Background images.
- Borders and border radius.
- Shadows.
- Opacity.
- CSS transforms.
- Global styles.
- CSS classes.
- CSS custom properties.
- Responsive styling.

### Website elements

Support common elements such as:

- Sections and containers.
- Headings and paragraphs.
- Buttons and links.
- Images and videos.
- Navigation bars.
- Lists and tables.
- Icons.
- Cards.
- Galleries.
- Forms.
- Dividers.
- Embedded content.
- Custom HTML elements.

### Responsive editing

- Desktop, tablet and mobile breakpoints.
- Custom breakpoints.
- Responsive style inheritance.
- Breakpoint-specific overrides.
- Accurate viewport previews.
- Clear indicators for inherited and overridden styles.
- Responsive layout validation.

### Reusable design systems

- Reusable components.
- Shared headers and footers.
- Global typography.
- Global color palettes.
- Design tokens.
- CSS variables.
- Shared styles.
- Component properties and variants where supported.

### Website management

- Multi-page websites.
- Page naming and organization.
- Navigation management.
- Internal page linking.
- Asset and image management.
- SEO metadata.
- Open Graph settings.
- Favicons.
- Website preview.
- Custom HTML, CSS and JavaScript.
- Project import and export.

The editing canvas must accurately represent the generated and published website.

Treat discrepancies between the editor, preview and published output as significant bugs.

## 8. Authentication and account security

Silex Vibe must support multiple independent users.

Create modern, responsive pages for:

- Sign in.
- Sign up.
- Email verification.
- Account recovery.
- Account settings.
- Invitation redemption.
- Beta access information.

### Primary authentication

Email-based authentication should be the primary option.

Support secure email verification codes or passwordless passcodes.

Use Brevo for transactional email delivery.

Implement:
- Cryptographically secure, single-use verification codes.
- Short expiration periods.
- Strict verification attempt limits.
- Resend cooldowns.
- Rate limiting.
- Protection against account enumeration.
- Protection against automated account creation.
- Secure account recovery.
- Session expiration and revocation.

Do not treat a short reusable PIN as a secure account password.

If conventional password authentication is introduced, use an appropriate password hashing algorithm and modern password security practices.

### Secondary authentication

Google OAuth should be available as an optional secondary sign-in method.

- Secure OAuth authorization flows.
- State and nonce validation where applicable.
- PKCE where applicable.
- Secure account linking.
- Explicit verification of account ownership before linking identities.
- Protection against account takeover.

GitHub and Cloudflare account connections should primarily be used for publishing and must remain separate from the user's Silex Vibe authentication session.

### Email infrastructure

Use Brevo for:
- Verification codes.
- Invitations.
- Account recovery.
- Important security notifications.
- Publishing notifications where appropriate.

Use lightweight, branded email templates.

Configure SPF, DKIM and DMARC where supported.

Monitor Brevo usage and prevent abuse or excessive email consumption.

Never expose the Brevo API key to the frontend.

## 9. Invite-only beta program

Initially, the platform should be accessible to invited users only.

This is necessary to control Cloudflare and Brevo free-tier resource consumption.

Implement configurable registration modes:

- Public registration.
- Invite-only registration.
- Registration disabled.
- Restricted beta access for approved accounts.

Existing approved users should normally remain able to sign in when new registrations are disabled.

Provide a separate administrative option to restrict sign-ins during maintenance or emergencies.

### Invitation management

Administrators should be able to:

- Generate invitation codes.
- Create single-use or limited-use invitations.
- Set invitation expiration dates.
- Revoke unused invitations.
- View invitation redemption history.
- Restrict invitations to specific email addresses when desired.
- Set a maximum number of registered users.
- Disable new registrations.
- Enable or disable beta access.
- Approve individual users.

Apply invitation and registration restrictions on the backend, not just through frontend visibility.

Do not permit users to bypass invitation requirements through Google OAuth or other authentication methods.

## 10. User dashboard and project management

Each user must have their own private workspace.

Provide:
- Personal website dashboard.
- Multiple website projects.
- New project creation.
- Blank projects and template-based projects.
- Project thumbnails.
- Recent projects.
- Project renaming.
- Project duplication.
- Project deletion with confirmation.
- Project recovery where practical.
- Project import and export.
- Autosaving.
- Version history.
- Website publishing history.
- Connected hosting accounts.
- Account and privacy settings.
- Personal resource usage information.

Users should be able to create and manage multiple independent websites.

All project ownership and permissions must be verified server-side.

One user must never be able to view, modify, publish or delete another user's private projects without explicit authorization.

## 11. Administrator console

Create a dedicated administrative console at:

`/asensado/admin`

This is intended for managing the entire Silex Vibe operation.

The URL itself must not be treated as a security measure.

Require server-side administrator authorization, secure authentication and additional verification for sensitive administrative actions.

### Overview dashboard

Display:
- Overall platform health.
- Total registered users.
- Active users.
- Total website projects.
- Published websites.
- Recent deployments.
- Failed deployments.
- API request volume.
- Database usage.
- Asset storage usage.
- Email consumption.
- Current infrastructure status.
- Recent system errors.
- Relevant performance metrics.

Clearly distinguish live measurements, estimated usage and delayed provider statistics.

Never fabricate system status information.

### User management

- View registered users.
- Search and filter accounts.
- Approve or suspend accounts.
- Manage administrator roles.
- Revoke active sessions.
- Manage beta eligibility.
- View account creation dates.
- View relevant usage statistics.
- Enforce account and project limits.

Do not expose users' verification codes, passwords, authentication tokens, hosting credentials or private project contents through ordinary administrative views.

### Beta management

- Enable or disable invite-only registration.
- Enable or disable public registration.
- Enable or disable new sign-ups.
- Restrict access to approved beta users.
- Generate and revoke invitation codes.
- Configure maximum account limits.
- Enable maintenance mode.

### System controls

- Configure global quotas.
- Configure per-user quotas.
- Configure website project limits.
- Configure deployment limits.
- Configure upload and storage limits.
- Configure email limits.
- Enable or disable nonessential features.
- Display system warnings.
- View sanitized operational logs.
- View security-related audit events.
- Monitor service outages.

Sensitive administrator actions must require re-authentication where appropriate.

Maintain audit logs of significant administrative changes.

## 12. Cloudflare free-tier infrastructure

The platform must be designed to operate primarily within my existing Cloudflare free tier.

Evaluate:
- Cloudflare Pages for the frontend.
- Cloudflare Workers for backend APIs.
- Cloudflare D1 for relational data.
- Cloudflare R2 for assets, where appropriate.
- Cloudflare caching and CDN capabilities.
- GitHub for source code management.
- GitHub Actions for heavier builds and automated testing.
- Brevo for transactional emails.

Inspect the existing Silex Node.js architecture before determining the migration strategy.

Do not assume that a conventional Node.js server can run unchanged inside Cloudflare Workers.

Where necessary:
- Adapt server functionality to Workers-compatible APIs.
- Move suitable processing into the browser.
- Offload computationally expensive builds to GitHub Actions.
- Optimize static asset delivery.
- Avoid unnecessary database requests.
- Cache frequently accessed non-sensitive information.
- Minimize background processes.

Verify current Cloudflare, GitHub and Brevo limits against official documentation.

Do not activate paid services, incur charges or require paid infrastructure without my explicit permission.

If a service requires billing information or creates potential overage charges, clearly disclose that before enabling it.

## 13. Resource monitoring and quota protection

Resource management is essential because the platform will serve multiple users.

Implement usage tracking for:
- Worker requests.
- Worker processing limits.
- D1 reads and writes.
- Database storage.
- Asset storage.
- Asset operations.
- Website deployments.
- Email delivery.
- Other relevant provider limits.

### Default thresholds

- 50%: Administrative warning.
- 80%: Default maximum operational target.

Implement appropriate restrictions as limits approach.

Where provider statistics are delayed, use conservative application-side estimates and safety margins.

Quota protections should:
- Prevent uncontrolled usage.
- Protect existing user projects.
- Preserve authentication and essential recovery operations.
- Restrict nonessential operations before critical functionality.
- Prevent individual users from exhausting shared resources.
- Provide clear, understandable user-facing messages.
- Avoid unexpected costs.
- Reset usage counters according to actual provider quota periods.

Administrators should be able to adjust limits safely.

Avoid excessive polling of provider APIs that would itself consume unnecessary resources.

## 14. Direct website publishing

Users must be able to create websites and publish them directly from Silex Vibe.

Publishing should not require manual downloads, terminal commands or repeated file uploads.

Users should be able to connect their own hosting accounts so their published websites do not unnecessarily consume my platform's hosting allocation.

### GitHub integration

Implement secure GitHub account integration.

Support:
- Connecting and disconnecting GitHub accounts.
- Creating or selecting repositories.
- Publishing generated website files.
- GitHub Pages deployment.
- Deployment status reporting.
- Updating previously published websites.
- Deployment history.
- Repository selection and permissions.
- Graceful handling of revoked or expired authorization.

Prefer appropriately scoped GitHub App permissions where practical.

Never request access to unrelated repositories without a genuine requirement.

Respect GitHub Pages usage restrictions and clearly explain when another hosting provider is more suitable.

### Cloudflare Pages integration

Implement secure Cloudflare account integration using supported authorization methods.

Support:
- Connecting and disconnecting Cloudflare accounts.
- Creating or selecting Pages projects.
- Direct website deployment.
- Updating existing websites.
- Deployment history.
- Custom domain configuration where supported.
- Deployment status and error reporting.
- Secure handling of narrowly scoped API credentials.

Prefer supported authorization flows over manually supplied API tokens where available.

Never request a user's global Cloudflare API key.

If scoped API tokens are necessary, provide clear instructions for generating the minimum required permissions.

### Publishing experience

The intended workflow is:

1. Create a Silex Vibe account.
2. Create a website project.
3. Design the website visually.
4. Connect a GitHub or Cloudflare account.
5. Select the publishing destination.
6. Click Publish.
7. Receive a live website URL.
8. Return to the editor whenever changes are needed.
9. Republish updated content.

Provide meaningful deployment progress, success messages and actionable error explanations.

Do not report a deployment as successful until the hosting provider confirms it.

## 15. Project portability and export

Avoid vendor lock-in entirely.

Support:
- Editable project export.
- Editable project import.
- Downloadable ZIP archives.
- HTML, CSS and JavaScript export.
- Associated images and assets.
- GitHub repository export.
- Cloudflare Pages publishing.

Preserve editable project data separately from generated production files.

Users must be able to return to Silex Vibe, make changes and republish their websites without rebuilding their projects.

Published websites must remain functional independently of Silex Vibe.

Exported static websites must not require a Silex Vibe account, proprietary runtime or subscription to remain operational.

Where dynamic features require a backend, clearly document their dependencies and provide portable alternatives where practical.

## 16. Security and privacy

Security is the highest priority of this project.

Treat the platform as a multi-tenant production application, even during its beta phase.

Assume that malicious users may attempt to bypass access controls, steal credentials, exploit the editor or compromise other accounts.

### Authentication security

- Secure session management.
- Secure, HttpOnly cookies.
- Appropriate SameSite cookie settings.
- CSRF protection.
- OAuth security validation.
- Session rotation.
- Session revocation.
- Protection against brute-force attempts.
- Account enumeration protection.
- Secure account recovery.
- Administrator re-authentication.
- Additional administrator authentication protections.

### Credential protection

Protect:
- GitHub access tokens.
- Cloudflare API credentials.
- Google OAuth credentials.
- Brevo API credentials.
- Session secrets.
- Database credentials.
- Other user-provided secrets.

Sensitive credentials must:
- Never appear in frontend bundles.
- Never appear in GitHub commits.
- Never appear in application logs.
- Never appear in error messages.
- Never be accessible to unrelated users.
- Never be displayed in plaintext to administrators.
- Be encrypted at rest where storage is necessary.
- Be transmitted exclusively over HTTPS.
- Use narrowly scoped permissions.
- Support revocation and rotation.

Avoid storing long-lived credentials when short-lived authorization or secure token exchange can accomplish the same operation.

Use authenticated encryption and documented key-management procedures.

### Application security

Implement protections against:
- Cross-site scripting.
- SQL injection.
- CSRF.
- Broken access control.
- Insecure direct object references.
- Server-side request forgery.
- Path traversal.
- Malicious file uploads.
- Privilege escalation.
- Account takeover.
- Session fixation.
- Open redirects.
- OAuth account-linking attacks.
- Abuse of publishing functionality.
- Dependency supply-chain attacks.

Apply server-side validation and authorization to every sensitive operation.

### Website editor isolation

Users must be allowed to create websites containing custom code without compromising the Silex Vibe platform or other users.

Implement:
- Properly isolated preview environments.
- Sandboxed website canvases.
- Appropriate cross-origin restrictions.
- Content Security Policy.
- Safe communication between the editor and preview.
- Protection against malicious HTML and JavaScript accessing editor sessions.
- Protection against imported projects executing privileged code.
- File upload validation.
- Safe handling of embedded content.

Do not execute arbitrary user JavaScript in the privileged editor or dashboard origin.

Use separate preview origins where necessary.

### Operational security

- Dependency vulnerability auditing.
- Automated secret scanning.
- Secure CI/CD permissions.
- Documented security procedures.
- Sanitized logs.
- Minimal data collection.
- Account deletion and data deletion procedures.
- Security incident response documentation.
- SECURITY.md for responsible vulnerability reporting.

No software can guarantee that credentials will never be compromised. The goal is to minimize exposure, prevent foreseeable attacks and limit damage if a component is compromised.

## 17. Stability and data protection

Stability is as important as security.

Prevent:
- Project corruption.
- Unexpected project resets.
- Lost edits.
- Silent saving failures.
- Broken undo and redo.
- Duplicate deployments.
- Conflicting updates.
- Unhandled exceptions.
- Browser freezes.
- Infinite loading states.
- Memory leaks.
- Unbounded resource consumption.

Implement:
- Reliable autosaving.
- Debounced saving.
- Local recovery copies where appropriate.
- Save status indicators.
- Unsaved changes warnings.
- Versioned project schemas.
- Safe schema migrations.
- Conflict detection.
- Project backups.
- Restore mechanisms.
- Atomic or transactional updates where possible.
- Retry mechanisms with appropriate backoff.
- Graceful handling of internet disconnections.
- Recovery after browser crashes.
- Clear error messages.

Do not silently discard user changes.

Prioritize preserving user data over continuing an operation that could cause corruption.

## 18. Performance and optimization

Silex Vibe must be extremely fast and lightweight.

Avoid unnecessary framework migrations, bloated dependencies, excessive JavaScript and expensive visual effects.

### Frontend optimization

- Minimize initial JavaScript bundle size.
- Use code splitting.
- Lazy-load nonessential modules.
- Optimize CSS.
- Optimize icons and fonts.
- Avoid unnecessary re-rendering.
- Optimize canvas rendering.
- Virtualize large element lists where appropriate.
- Optimize image loading.
- Compress assets.
- Eliminate unused dependencies.
- Avoid excessive animations.
- Respect reduced-motion preferences.

### Backend optimization

- Efficient database queries.
- Appropriate database indexing.
- Minimal API request volume.
- Effective caching.
- Efficient asset storage.
- Reduced background operations.
- Rate limiting.
- Efficient publishing workflows.

### Performance targets

- Aim for Lighthouse performance scores of at least 95 on public-facing pages under documented test conditions.
- Measure editor performance separately.
- Maintain smooth interactions while dragging, resizing and editing elements.
- Minimize memory consumption.
- Support realistic multi-page websites.
- Maintain responsive editing on lower-powered hardware.
- Measure cold-load performance and repeat visits.
- Test performance on mobile browsers.

Reference testing hardware:
- Lenovo ThinkPad T14 Gen 1.
- Intel Core i5-10210U.
- Debian Linux.

Also test representative mobile hardware.

Establish measurable memory, bundle-size and interaction-latency budgets after benchmarking the upstream application.

Do not claim performance improvements without actual measurements.

## 19. Advanced Webflow and Wix feature parity

After the core editor is functional and stable, progressively implement missing features.

### Advanced design

- Visual animation timeline.
- Scroll-triggered animations.
- Hover interactions.
- Click interactions.
- Entrance and exit animations.
- CSS transitions.
- Component properties.
- Component variants.
- Advanced responsive layouts.
- Visual design tokens.
- Advanced reusable design systems.

### Beginner-friendly features

- Ready-made website sections.
- Professionally designed templates.
- Visual layout presets.
- Guided responsive editing.
- Alignment guides.
- Intuitive image cropping.
- Simple navigation creation.
- Easy global theme customization.
- Preconfigured galleries and forms.

### Content management

- Native CMS collections.
- Custom collection fields.
- Dynamic collection pages.
- Blog management.
- Content relationships.
- Visual form builder.
- Form submission management.
- Content import and export.

### Professional features

- Version history.
- Project restoration.
- Collaboration and sharing.
- Role-based project permissions.
- Accessibility auditing.
- SEO auditing.
- Custom domain management.
- Publishing rollback.
- Preview links.

Research feasibility and prioritize features based on actual user value, security, performance and infrastructure requirements.

Do not implement AI functionality.

## 20. Accessibility

Follow WCAG 2.2 AA principles wherever practical.

Support:
- Keyboard navigation.
- Visible focus states.
- Screen-reader labels.
- Accessible form controls.
- Sufficient color contrast.
- Reduced-motion preferences.
- Appropriate touch target sizes.
- Semantic HTML.
- Accessible editing alternatives to drag-and-drop.

Help users create accessible websites through:
- Image alternative text controls.
- Semantic heading hierarchy.
- Accessible form labels.
- Contrast warnings.
- Meaningful link text.
- Accessibility validation where practical.

## 21. Testing and quality assurance

Do not declare a feature complete until it has been adequately tested.

### Automated testing

Implement appropriate:
- Unit tests.
- Integration tests.
- End-to-end browser tests.
- Authentication tests.
- Authorization tests.
- Security regression tests.
- Deployment tests.
- Project serialization tests.
- Responsive layout tests.
- Performance regression tests.

Use suitable browser automation tools, such as Playwright, where practical.

### Editor testing

Verify:
- Drag-and-drop with mouse input.
- Drag-and-drop or equivalent editing with touch input.
- Element nesting.
- Element reordering.
- Direct text editing.
- Resizing.
- Styling controls.
- Responsive breakpoints.
- Undo and redo.
- Component reuse.
- Multi-page navigation.
- Asset management.
- Project saving.
- Project restoration.
- Project import and export.
- Preview accuracy.
- Published website accuracy.

### Security testing

Verify:
- Users cannot access other users' projects.
- Invite restrictions cannot be bypassed.
- Verification codes cannot be reused.
- Authentication attempts are rate-limited.
- OAuth account linking is secure.
- Administrator endpoints reject unauthorized users.
- Credentials are not exposed to clients or logs.
- Malicious website code cannot access privileged editor sessions.
- Publishing permissions cannot be abused.
- File uploads are appropriately validated.

### Infrastructure testing

Verify:
- Cloudflare compatibility.
- Quota protections.
- Brevo email delivery.
- Google OAuth.
- GitHub integration.
- Cloudflare Pages deployment.
- Failure recovery.
- Expired credential handling.
- Network disconnection behavior.
- Resource exhaustion handling.

### Cross-device testing

Test desktop, tablet and mobile layouts.

Verify functionality across major supported browsers.

Clearly distinguish:
- Successfully tested features.
- Partially tested features.
- Untested features.
- Known bugs.
- Features requiring credentials or external access.

Never fabricate test results.

## 22. Development roadmap

Use the following roadmap as a starting point. Adjust it based on upstream research and technical dependencies.

### Version 0.1.0: Foundation and core editor

- Establish the upstream fork.
- Preserve licensing and attribution.
- Establish baseline tests.
- Modernize the editor interface.
- Implement responsive editing.
- Verify existing drag-and-drop functionality.
- Improve beginner usability.
- Establish performance benchmarks.
- Address critical upstream security and stability issues.

### Version 0.2.0: Platform and authentication

- Cloudflare-compatible infrastructure.
- Email passcode authentication.
- Brevo integration.
- Optional Google OAuth.
- User dashboard.
- Multi-user project management.
- Autosaving.
- Invite-only registration.
- Fundamental administrator controls.

### Version 0.3.0: Publishing

- GitHub account connection.
- GitHub Pages publishing.
- Cloudflare account connection.
- Cloudflare Pages publishing.
- Editable project portability.
- Static website export.
- Deployment status tracking.
- Credential security testing.

### Version 0.4.0: Administration and optimization

- Complete administrator console.
- Resource monitoring.
- Quota protections.
- Security audit logs.
- Improved mobile editing.
- Performance optimization.
- Data recovery improvements.

### Version 0.5.0: Advanced design

- Reusable design systems.
- Component properties and variants.
- Advanced styling.
- Visual animations.
- Website interactions.
- Improved templates and prebuilt sections.

### Version 0.6.0: Content management

- Native CMS.
- Dynamic content.
- Collection pages.
- Visual forms.
- Content management tools.

### Version 0.7.0: Professional features

- Advanced templates.
- Accessibility auditing.
- SEO tools.
- Publishing improvements.
- Custom domain management.

### Version 0.8.0: Collaboration

- Project sharing.
- Project permissions.
- Collaboration.
- Version history.
- Restoration and rollback.

### Version 0.9.0: Release preparation

- Comprehensive security review.
- Comprehensive stability testing.
- Cross-browser verification.
- Mobile compatibility testing.
- Performance benchmarking.
- Documentation improvements.
- Bug fixes.

### Version 1.0.0: Stable public release

- Production-ready website editor.
- Reliable authentication.
- Secure multi-user architecture.
- Direct website publishing.
- Complete administrative controls.
- Validated performance and security.
- Documented deployment process.

Do not postpone security or stability improvements until the final development stages. They must be addressed throughout development.

## 23. Development workflow

Work autonomously wherever practical.

- Inspect the actual source code.
- Make logical, incremental changes.
- Use descriptive Git commits.
- Maintain GitHub issues and milestones.
- Document architectural decisions.
- Preserve working upstream functionality.
- Avoid unnecessary rewrites.
- Test changes before committing.
- Review code for security and stability.
- Maintain clear release notes.
- Report blockers honestly.
- Request credentials only when genuinely required.
- Never request that secrets be committed to GitHub.
- Never enable paid services without approval.
- Never implement AI integrations.
- Never introduce subscriptions or paywalled editor features.

If access to my GitHub account or Cloudflare account is unavailable, continue with local development wherever possible and provide the exact steps needed to establish access.

Do not falsely claim that repositories, deployments or integrations have been created.

## 24. Deployment and installation documentation

Provide detailed instructions for:

- Local development.
- Linux development environments.
- Dependency installation.
- Building the application.
- Running tests.
- Configuring Cloudflare.
- Configuring D1.
- Configuring R2 if required.
- Configuring Google OAuth.
- Configuring Brevo.
- Configuring GitHub integration.
- Configuring Cloudflare publishing.
- Establishing the initial administrator account.
- Generating beta invitation codes.
- Deploying updates.
- Rolling back failed releases.
- Backing up and restoring project data.
- Rotating credentials.
- Troubleshooting common problems.

Provide a secure example environment configuration without real credentials.

Where practical, provide a simple installation or deployment script.

## 25. Initial execution instructions

Begin actual development immediately.

1. Inspect the upstream Silex V3 repository.
2. Establish the Silex-Vibe fork or local working repository.
3. Confirm upstream licensing requirements.
4. Build and test the unmodified application.
5. Audit existing security, stability and performance issues.
6. Compare existing features with Webflow and Wix.
7. Establish the initial architecture and development milestones.
8. Begin implementing the redesigned, mobile-first editor.
9. Verify functional drag-and-drop and WYSIWYG editing.
10. Build and test the modified application.
11. Commit verified changes.
12. Report completed work, test results, known limitations and remaining tasks.

Do not stop after producing a conceptual mockup, research report or development plan.

Do not prioritize a visually impressive interface over a functional website builder.

The final objective is a genuinely usable, secure, stable, lightweight, responsive and free alternative to Webflow and Wix that anyone can use, from complete beginners to professional web developers.

**Project name:** Silex Vibe

**Developer and maintainer:** Asensado

**License:** AGPLv3

**Initial version:** 0.1.0

**Hosting:** Cloudflare free tier, supplemented by GitHub where appropriate

**Primary authentication:** Email verification codes through Brevo

**Secondary authentication:** Google OAuth

**Publishing destinations:** GitHub and Cloudflare Pages

**Initial registration:** Invite-only beta

**Administrator console:** /asensado/admin

**AI functionality:** None

**Highest priorities:** Security, stability, data protection, functional WYSIWYG editing and performance.