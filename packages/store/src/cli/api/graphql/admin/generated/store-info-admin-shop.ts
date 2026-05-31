/* eslint-disable @typescript-eslint/consistent-type-definitions */
import * as Types from './types.js'

import {TypedDocumentNode as DocumentNode} from '@graphql-typed-document-node/core'

export type StoreInfoAdminShopQueryVariables = Types.Exact<{[key: string]: never}>

export type StoreInfoAdminShopQuery = {
  shop: {shopOwnerName: string; ianaTimezone: string; setupRequired: boolean; features: {shopifyPlus: boolean}}
}

export const StoreInfoAdminShop = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: {kind: 'Name', value: 'StoreInfoAdminShop'},
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: {kind: 'Name', value: 'shop'},
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {kind: 'Field', name: {kind: 'Name', value: 'shopOwnerName'}},
                {kind: 'Field', name: {kind: 'Name', value: 'ianaTimezone'}},
                {kind: 'Field', name: {kind: 'Name', value: 'setupRequired'}},
                {
                  kind: 'Field',
                  name: {kind: 'Name', value: 'features'},
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {kind: 'Field', name: {kind: 'Name', value: 'shopifyPlus'}},
                      {kind: 'Field', name: {kind: 'Name', value: '__typename'}},
                    ],
                  },
                },
                {kind: 'Field', name: {kind: 'Name', value: '__typename'}},
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<StoreInfoAdminShopQuery, StoreInfoAdminShopQueryVariables>
