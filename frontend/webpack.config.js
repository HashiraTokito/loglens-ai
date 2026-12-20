import path from "path";
import HtmlWebpackPlugin from "html-webpack-plugin";

export default {
  entry: "./src/main.jsx",
  output: {
    publicPath: "/",
    path: path.resolve(process.cwd(), "dist"),
    filename: "bundle.[contenthash].js",
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: "babel-loader",
          options: {
            presets: [
              "@babel/preset-env",
              // production-safe JSX transform: never emit the dev-only jsxDEV path
              ["@babel/preset-react", { runtime: "automatic", development: false }],
            ],
          },
        },
      },
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader"],
      },
      {
        test: /\.(svg|png|jpg|jpeg|gif)$/i,
        type: "asset/resource",
      },
    ],
  },
  resolve: { extensions: [".js", ".jsx"] },
  // Conservative production optimization:
  //  - no module concatenation, no used-exports marking, no side-effect skipping
  //  - minimize:false — the terser pass was proven (headless smoke test) to emit
  //    a broken bundle for this dependency graph: the react-compiler-runtime
  //    shim ends up referencing a mangled-away binding ("y is not defined"),
  //    which crashes module evaluation and leaves React mounting nothing.
  //    Skipping minification keeps mode='production' benefits (production
  //    react/react-dom builds, NODE_ENV=production, jsxDEV-free JSX output)
  //    without the faulty transform. Cost: a larger, but verified-working, bundle.
  optimization: {
    concatenateModules: false,
    usedExports: false,
    sideEffects: false,
    minimize: false,
  },
  plugins: [new HtmlWebpackPlugin({ template: "./index.html" })],
  devServer: { port: 5173, hot: true, historyApiFallback: true },
};
