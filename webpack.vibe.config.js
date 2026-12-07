// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
const path = require('node:path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const MiniCssExtractPlugin = require('mini-css-extract-plugin')
const vibeVersion = require('./package.json').version
module.exports = {
  mode: 'production',
  devtool: false,
  entry: { main: './editor/vibe/index.ts', home: './editor/vibe/home.ts', dashboard: './editor/vibe/dashboard.ts', plugins: './editor/vibe/plugins.ts', signin: './editor/vibe/signin.ts', admin: './editor/vibe/admin.ts' },
  output: { path: path.resolve(__dirname, 'dist/vibe'), filename: 'js/[name].[contenthash:8].js', publicPath: '/', clean: true },
  resolve: { extensions: ['.ts', '.js'], alias: { '~/editor': path.resolve(__dirname, 'editor'), '~/common': path.resolve(__dirname, 'common') } },
  module: { rules: [
    { test: /\.ts$/, loader: 'ts-loader', options: { transpileOnly: true } },
    { test: /\.scss$/, use: [MiniCssExtractPlugin.loader, 'css-loader', { loader: 'sass-loader', options: { sassOptions: { quietDeps: true } } }] },
  ] },
  optimization: { runtimeChunk: 'single', splitChunks: { chunks: 'all', cacheGroups: { engine: { test: /[\\/]node_modules[\\/].*grapesjs[\\/]/, name: 'editor-engine', enforce: true } } } },
  plugins: [
    new webpack.DefinePlugin({ SILEX_VERSION_ENV: JSON.stringify(require('./package.json').version) }),
    new MiniCssExtractPlugin({ filename: 'css/[name].[contenthash:8].css' }),
    new HtmlWebpackPlugin({ template: './editor/vibe/index.ejs', filename: 'editor.html', chunks: ['main'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/home.ejs', filename: 'index.html', chunks: ['home'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/privacy.ejs', filename: 'privacy.html', chunks: ['home'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/terms.ejs', filename: 'terms.html', chunks: ['home'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/security.ejs', filename: 'security.html', chunks: ['home'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/dashboard.ejs', filename: 'dashboard.html', chunks: ['dashboard'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/plugins.ejs', filename: 'plugins.html', chunks: ['plugins'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/signin.ejs', filename: 'signin.html', chunks: ['signin'], inject: false, templateParameters: { vibeVersion } }),
    new HtmlWebpackPlugin({ template: './editor/vibe/admin.ejs', filename: 'asensado/admin/index.html', chunks: ['admin'], inject: false, templateParameters: { vibeVersion } }),
  ],
}
