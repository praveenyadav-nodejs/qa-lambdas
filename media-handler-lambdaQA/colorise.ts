import fs from "fs";
import deepai from "deepai";

deepai.setApiKey("8a1bc7fe-c36c-4dc1-b59a-e9c8f2c1d792");

async function coloriseImage() {
  const result = await deepai.callStandardApi("colorizer", {
    image: fs.createReadStream("/tmp/bnw.jpg"),
  });
  return result;
}

export { coloriseImage };
