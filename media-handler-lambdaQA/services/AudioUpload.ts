import { execFile } from "child_process";
import chmod from "chmod";
import fs from "fs";
import { ncp } from "ncp";
import contentTypes from "../MimeTypes";
import { putDataInS3 } from "../utils/S3Util";

const destinationBucketName = "cueback-media-dev";
const audioFolderName = "audio";

async function convertToMP3(tempFileSaveLocation: string) {
  return new Promise((resolve, reject) => {
    ncp(
      "ffmpeg-static/",
      "/tmp/ffmpeg",
      {
        clobber: false,
      },
      (err) => {
        if (err) {
          reject(err);
        } else {
          chmod("/tmp/ffmpeg/ffmpeg", { execute: true });

          execFile(
            "/tmp/ffmpeg/ffmpeg",
            ["-i", `${tempFileSaveLocation}`, "-f", "mp3", "/tmp/temp.mp3"],
            {},
            (error, stdout) => {
              if (error) {
                reject(error);
              } else {
                resolve(stdout);
              }
            },
          );
        }
      },
    );
  });
}

async function processAudio(
  fileData: { Body: Buffer },
  fileName: string,
  fileExtension: string,
  mediaID: string | number,
) {
  const response: {
    mp3Url?: string;
    originalUrl?: string;
    contentType?: string;
  } = {};
  if (fileExtension == "mp3") {
    response.mp3Url = await putDataInS3({
      Body: fileData.Body,
      Bucket: `${destinationBucketName}/${audioFolderName}/mp3`,
      ContentType: "audio/mpeg",
      Key: `${mediaID}.mp3`,
    });
    console.log("mp3 uploaded in s3");
    response.contentType = "audio";
  } else {
    const tempFileSaveLocation = `/tmp/temp.${fileExtension}`;
    const contentType = contentTypes[`.${fileExtension}`];

    fs.writeFileSync(tempFileSaveLocation, fileData.Body);

    await convertToMP3(tempFileSaveLocation);

    response.originalUrl = await putDataInS3({
      Body: fileData.Body,
      Bucket: `${destinationBucketName}/${audioFolderName}/original`,
      ContentType: contentType,
      Key: `${mediaID}.${fileExtension}`,
    });

    response.mp3Url = await putDataInS3({
      Body: fs.readFileSync("/tmp/temp.mp3"),
      Bucket: `${destinationBucketName}/${audioFolderName}/mp3`,
      ContentType: "audio/mpeg",
      Key: `${mediaID}.mp3`,
    });
    console.log("mp3 uploaded in s3");
    response.contentType = "audio";
  }
  return response;
}

export { processAudio };
