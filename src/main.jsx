import React from "react";
import ReactDOM from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import App from "./app/App.jsx";
import "./styles/index.css";

const platform = Capacitor.getPlatform();
const isNative = Capacitor.isNativePlatform();

if (isNative) {
  document.documentElement.classList.add("is-native-app");
}

if (isNative && platform === "android") {
  document.documentElement.classList.add("is-native-android");

  const applyAndroidBottomInset = () => {
    const vv = window.visualViewport;

    if (!vv) {
      document.documentElement.style.setProperty(
        "--android-bottom-ui-offset",
        "0px"
      );
      return;
    }

    const bottomInset = Math.max(
      0,
      window.innerHeight - (vv.height + vv.offsetTop)
    );

    document.documentElement.style.setProperty(
      "--android-bottom-ui-offset",
      `${Math.round(bottomInset)}px`
    );
  };

  applyAndroidBottomInset();

  window.addEventListener("resize", applyAndroidBottomInset);
  window.addEventListener("orientationchange", applyAndroidBottomInset);

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", applyAndroidBottomInset);
    window.visualViewport.addEventListener("scroll", applyAndroidBottomInset);
  }
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);