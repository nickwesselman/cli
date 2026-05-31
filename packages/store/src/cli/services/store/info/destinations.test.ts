import {fetchDestinationsContext} from './destinations.js'
import {businessPlatformRequestDoc} from '@shopify/cli-kit/node/api/business-platform'
import {ensureAuthenticatedBusinessPlatform} from '@shopify/cli-kit/node/session'
import {AbortError} from '@shopify/cli-kit/node/error'
import {describe, test, expect, vi, beforeEach} from 'vitest'

vi.mock('@shopify/cli-kit/node/api/business-platform')
vi.mock('@shopify/cli-kit/node/session')

const SHOP = 'shop.myshopify.com'

function destinationNode(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://destination/Destination/1',
    publicId: 'dest-public-1',
    name: 'Shop',
    handle: 'shop',
    shortName: 'shop',
    primaryDomain: `https://${SHOP}`,
    webUrl: `https://${SHOP}/admin`,
    status: 'ACTIVE',
    accountStatus: 'ACTIVE',
    isAppDevelopment: false,
    lastAccess: '2026-05-20T00:00:00.000Z',
    ...overrides,
  }
}

describe('fetchDestinationsContext', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(ensureAuthenticatedBusinessPlatform).mockResolvedValue('bp-token')
  })

  test('throws AbortError when no destination matches the domain', async () => {
    vi.mocked(businessPlatformRequestDoc).mockResolvedValueOnce({
      currentUserAccount: {destinations: {nodes: []}},
    } as never)

    const err = await fetchDestinationsContext({store: SHOP}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AbortError)
    expect((err as AbortError).message).toContain(SHOP)
  })

  test('throws AbortError when domain match is missing from results', async () => {
    vi.mocked(businessPlatformRequestDoc).mockResolvedValueOnce({
      currentUserAccount: {
        destinations: {
          nodes: [
            destinationNode({
              primaryDomain: 'https://other.myshopify.com',
              webUrl: 'https://other.myshopify.com/admin',
            }),
          ],
        },
      },
    } as never)

    const err = await fetchDestinationsContext({store: SHOP}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AbortError)
    expect((err as AbortError).message).toContain(SHOP)
  })

  test('derives canonical myshopify handle from primaryDomain when BP returns handle: null', async () => {
    vi.mocked(businessPlatformRequestDoc)
      .mockResolvedValueOnce({
        currentUserAccount: {
          destinations: {
            nodes: [
              destinationNode({
                handle: null,
                shortName: 'ACT',
                primaryDomain: `https://${SHOP}`,
                webUrl: `https://${SHOP}/admin`,
              }),
            ],
          },
        },
      } as never)
      .mockResolvedValueOnce({
        currentUserAccount: {organizationForDestination: {id: 'gid', name: 'Org'}},
      } as never)

    const ctx = await fetchDestinationsContext({store: SHOP})

    expect(ctx.destination.handle).toBe('shop')
  })

  test('searches BP with the subdomain rather than the full FQDN', async () => {
    vi.mocked(businessPlatformRequestDoc)
      .mockResolvedValueOnce({
        currentUserAccount: {destinations: {nodes: [destinationNode()]}},
      } as never)
      .mockResolvedValueOnce({
        currentUserAccount: {organizationForDestination: {id: 'gid', name: 'Org'}},
      } as never)

    await fetchDestinationsContext({store: SHOP})

    expect(vi.mocked(businessPlatformRequestDoc).mock.calls[0]?.[0].variables).toEqual({search: 'shop'})
  })

  test('returns destination + owning org on success', async () => {
    vi.mocked(businessPlatformRequestDoc)
      .mockResolvedValueOnce({
        currentUserAccount: {destinations: {nodes: [destinationNode()]}},
      } as never)
      .mockResolvedValueOnce({
        currentUserAccount: {
          organizationForDestination: {
            id: Buffer.from('gid://organization/Organization/123').toString('base64'),
            name: 'Acme Org',
          },
        },
      } as never)

    const ctx = await fetchDestinationsContext({store: SHOP})

    expect(ctx.destination.primaryDomain).toBe(`https://${SHOP}`)
    expect(ctx.owningOrg).toEqual({name: 'Acme Org', id: '123'})
    expect(ctx.owningOrgError).toBeUndefined()
  })

  test('records owning_org field error when the org request throws', async () => {
    vi.mocked(businessPlatformRequestDoc)
      .mockResolvedValueOnce({
        currentUserAccount: {destinations: {nodes: [destinationNode()]}},
      } as never)
      .mockRejectedValueOnce(new Error('boom'))

    const ctx = await fetchDestinationsContext({store: SHOP})

    expect(ctx.destination.primaryDomain).toBe(`https://${SHOP}`)
    expect(ctx.owningOrg).toBeUndefined()
    expect(ctx.owningOrgError).toEqual({
      source: 'bp_destinations',
      reason: 'Request failed: boom',
    })
  })

  test('records owning_org field error when the org is missing from response', async () => {
    vi.mocked(businessPlatformRequestDoc)
      .mockResolvedValueOnce({
        currentUserAccount: {destinations: {nodes: [destinationNode()]}},
      } as never)
      .mockResolvedValueOnce({
        currentUserAccount: {organizationForDestination: null},
      } as never)

    const ctx = await fetchDestinationsContext({store: SHOP})

    expect(ctx.owningOrg).toBeUndefined()
    expect(ctx.owningOrgError?.source).toBe('bp_destinations')
  })

  test('uses a provided token without re-authenticating', async () => {
    vi.mocked(businessPlatformRequestDoc).mockResolvedValueOnce({
      currentUserAccount: {destinations: {nodes: [destinationNode()]}},
    } as never)
    vi.mocked(businessPlatformRequestDoc).mockResolvedValueOnce({
      currentUserAccount: {organizationForDestination: {id: 'gid', name: 'O'}},
    } as never)

    await fetchDestinationsContext({store: SHOP, token: 'preset'})

    expect(ensureAuthenticatedBusinessPlatform).not.toHaveBeenCalled()
    expect(vi.mocked(businessPlatformRequestDoc).mock.calls[0]?.[0].token).toBe('preset')
  })
})
