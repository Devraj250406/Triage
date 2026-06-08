/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          strict: true,
          esModuleInterop: true,
          module: 'commonjs',
          target: 'es2020',
          moduleResolution: 'node',
          resolveJsonModule: true,
          types: ['jest'],
          baseUrl: '.',
          paths: {
            '@/*': ['./*'],
          },
        },
      },
    ],
  },
  transformIgnorePatterns: ['node_modules/'],
  verbose: true,
};
