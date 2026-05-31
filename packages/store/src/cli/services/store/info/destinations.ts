import {StoreInfoDestinations} from '../../../api/graphql/business-platform-destinations/generated/store-info-destinations.js'
import {StoreInfoOwningOrg} from '../../../api/graphql/business-platform-destinations/generated/store-info-owning-org.js'
import {AbortError} from '@shopify/cli-kit/node/error'
import {businessPlatformRequestDoc} from '@shopify/cli-kit/node/api/business-platform'
import {ensureAuthenticatedBusinessPlatform} from '@shopify/cli-kit/node/session'
import {numericIdFromEncodedGid} from '@shopify/cli-kit/common/gid'
import {extractHost, extractMyshopifyHandle} from '@shopify/cli-kit/common/url'
import type {
  StoreInfoDestinationsQuery,
  StoreInfoDestinationsQueryVariables,
} from '../../../api/graphql/business-platform-destinations/generated/store-info-destinations.js'
import type {
  StoreInfoOwningOrgQuery,
  StoreInfoOwningOrgQueryVariables,
} from '../../../api/graphql/business-platform-destinations/generated/store-info-owning-org.js'
import type {DestinationNode, DestinationsContext, OwningOrgInternal, StoreInfoFieldError} from './types.js'

type DestinationNodeFromQuery = NonNullable<
  StoreInfoDestinationsQuery['currentUserAccount']
>['destinations']['nodes'][number]

interface FetchDestinationsContextOptions {
  store: string
  token?: string
}

export async function fetchDestinationsContext(options: FetchDestinationsContextOptions): Promise<DestinationsContext> {
  const token = options.token ?? (await ensureAuthenticatedBusinessPlatform())
  const unauthorizedHandler = {
    type: 'token_refresh' as const,
    handler: async () => {
      const newToken = await ensureAuthenticatedBusinessPlatform()
      return {token: newToken}
    },
  }

  // BP's destinations.search matches against handle/name; using the subdomain widens the hit
  // rate vs. passing the full FQDN.
  const lowerStore = options.store.toLowerCase()
  const subdomain = lowerStore.replace(/\.myshopify\.com$/, '')

  const response = await businessPlatformRequestDoc<StoreInfoDestinationsQuery, StoreInfoDestinationsQueryVariables>({
    query: StoreInfoDestinations,
    token,
    variables: {search: subdomain},
    unauthorizedHandler,
  })

  const nodes = response.currentUserAccount?.destinations.nodes ?? []
  const matchedNode = nodes.find((node) => matchesStore(node, lowerStore))

  if (!matchedNode) {
    throw new AbortError(
      `Couldn't find a store with domain ${options.store} for the current account.`,
      'Verify the domain (must be the canonical `myshopify.com` FQDN) and that you are signed in to an account with access to the store. Inactive shops are not searchable.',
    )
  }

  // BP returns `handle: null` and a non-subdomain `shortName` for many shops; derive the
  // canonical myshopify handle from the URL fields so admin_url construction works.
  const canonicalHandle = extractMyshopifyHandle(matchedNode.primaryDomain) ?? extractMyshopifyHandle(matchedNode.webUrl)
  const matched: DestinationNode = {
    ...matchedNode,
    id: String(matchedNode.id),
    publicId: String(matchedNode.publicId),
    lastAccess: matchedNode.lastAccess == null ? null : String(matchedNode.lastAccess),
    handle: canonicalHandle ?? matchedNode.handle ?? null,
  }

  let owningOrg: OwningOrgInternal | undefined
  let owningOrgError: StoreInfoFieldError | undefined

  try {
    const orgResponse = await businessPlatformRequestDoc<StoreInfoOwningOrgQuery, StoreInfoOwningOrgQueryVariables>({
      query: StoreInfoOwningOrg,
      token,
      variables: {destinationPublicId: matched.publicId},
      unauthorizedHandler,
    })
    const org = orgResponse.currentUserAccount?.organizationForDestination
    if (org) {
      const decodedId = org.id ? numericIdFromEncodedGid(org.id) : undefined
      owningOrg = {
        name: org.name,
        ...(decodedId ? {id: decodedId} : {}),
      }
    } else {
      owningOrgError = {
        source: 'bp_destinations',
        reason: 'organizationForDestination returned no organization for this destination.',
      }
    }
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    owningOrgError = {
      source: 'bp_destinations',
      reason: `Request failed: ${errorMessage(error)}`,
    }
  }

  return {
    destination: matched,
    ...(owningOrg ? {owningOrg} : {}),
    ...(owningOrgError ? {owningOrgError} : {}),
  }
}

function matchesStore(node: DestinationNodeFromQuery, lowerStore: string): boolean {
  // BP returns URL strings (sometimes with scheme, sometimes bare) in primaryDomain/webUrl;
  // extract the hostname and compare. handle/shortName are unreliable (often null or an
  // abbreviation rather than the myshopify subdomain).
  return [node.primaryDomain, node.webUrl].some((value) => extractHost(value) === lowerStore)
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
