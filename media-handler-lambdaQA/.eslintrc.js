module.exports = {
  root: true,
  env: {
    commonjs: true,
    es2021: true,
    node: true,
    jest: true,
  },
  extends: [
    'airbnb-base',
    'plugin:jest/recommended',
    'plugin:security/recommended',
    'plugin:prettier/recommended',
  ],
  plugins: ['jest', 'security', 'prettier'],
  parserOptions: {
    ecmaVersion: 2018,
  },
  rules: {
    'no-console': 'error',
    'func-names': 'off',
    'no-underscore-dangle': 'off',
    'consistent-return': 'warn',
    'jest/expect-expect': 'off',
    'security/detect-object-injection': 'off',
    'import/no-unresolved': 'warn',
    eqeqeq: 'off',
    'no-unused-vars': 'warn',
    'class-methods-use-this': 0,
  },
};
