import { jsx, jsxs, Fragment } from './jsx-runtime.ts'
export { Fragment }
export const jsxDEV = (type: any, props: any, key: any, many: boolean) => (many ? jsxs : jsx)(type, props, key)
