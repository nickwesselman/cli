import {StoreInfoAdminShop} from '../../../api/graphql/admin/generated/store-info-admin-shop.js'
import {prepareAdminStoreGraphQLContext} from '../execute/admin-context.js'
import {adminRequestDoc} from '@shopify/cli-kit/node/api/admin'
import {AbortError} from '@shopify/cli-kit/node/error'
import {compact} from '@shopify/cli-kit/common/object'
import type {AdminShopFetchOutcome, AdminShopFields} from './types.js'
import type {
  StoreInfoAdminShopQuery,
  StoreInfoAdminShopQueryVariables,
} from '../../../api/graphql/admin/generated/store-info-admin-shop.js'

export async function fetchAdminShop(store: string): Promise<AdminShopFetchOutcome> {
  let context
  try {
    context = await prepareAdminStoreGraphQLContext({store})
  } catch (error) {
    return {
      skipped: true,
      reason: skipReasonForContextError(error, store),
    }
  }

  try {
    const response = await adminRequestDoc<StoreInfoAdminShopQuery, StoreInfoAdminShopQueryVariables>({
      query: StoreInfoAdminShop,
      session: context.adminSession,
      version: context.version,
      variables: {},
      responseOptions: {handleErrors: false},
    })

    return {
      skipped: false,
      shop: mapAdminShop(response.shop),
    }
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return {
      skipped: true,
      reason: `Admin API request failed: ${errorMessage(error)}`,
    }
  }
}

function mapAdminShop(shop: StoreInfoAdminShopQuery['shop']): AdminShopFields {
  return compact({
    shopOwnerName: shop.shopOwnerName,
    ianaTimezone: shop.ianaTimezone,
    setupRequired: shop.setupRequired,
    shopifyPlus: shop.features?.shopifyPlus,
  }) as AdminShopFields
}

function skipReasonForContextError(error: unknown, store: string): string {
  if (error instanceof AbortError) {
    // Most common: no stored session for this shop. Distinguish from other AbortErrors
    // (e.g. refresh failure) by surfacing the underlying message verbatim, with a hint
    // to run `store auth` when the message indicates a missing/expired session.
    const message = error.message
    if (/store auth|not authenticated|no stored|reauthenticate/i.test(message)) {
      return `No \`store auth\` for ${store} — run \`shopify store auth --store ${store}\` to enable these fields.`
    }
    return message
  }
  return `Could not prepare Admin context for ${store}: ${errorMessage(error)}`
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
