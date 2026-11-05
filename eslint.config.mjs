import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'

export default [
  {
    ignores: [
      '.next/**',
      'out/**',
      'build/**',
      'coverage/**',
      'next-env.d.ts',
      '.zcode/**',
      '.gitnexus/**',
      'public/**',
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  prettier,
]
