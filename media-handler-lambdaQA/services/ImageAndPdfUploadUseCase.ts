import axios from "axios";
import gs from "gs";
import fs from "fs";
import { putDataInS3 } from "../utils/S3Util";
import { coloriseImage } from "../colorise";
import {
  createThumbnailsAndUpload,
  createThumbnailForPdf,
} from "../utils/ThumbnailUtil";

const imageFolderName = "images";
const pdfFolderName = "pdf";
const thumbSizes = [400, 800, 1600, 2400];
const pdfThumbSize = 800;

async function createAndUploadThumbnails(
  fileData: { Body: Buffer },
  fileCT: string,
  mediaID: string | number,
  colorise: boolean,
  isBlackAndWhiteImage: boolean,
  memoryID: string | number,
  destinationBucketName: string,
) {
  const response: {
    originalImageUrl?: string;
    thumbUrl?: Array<Record<number, string>> | string;
    contentType?: string;
    originalPdfUrl?: string;
  } = {};
  const name = mediaID;
  if (fileCT.includes("image")) {
    console.log(
      `INFO : processImagesAndPdf : uploading ${mediaID}.jpg to S3 storage : ${destinationBucketName}/${memoryID}/images`,
    );
    response["originalImageUrl"] = await putDataInS3({
      Body: fileData.Body,
      Bucket: `${destinationBucketName}/${memoryID}/${mediaID}/images`,
      ContentType: "image/jpeg",
      Key: `${mediaID}.jpg`,
    });
    console.log(
      `INFO : processImagesAndPdf : uploaded ${mediaID}.jpg to S3 storage - ${destinationBucketName}/${memoryID}/images`,
    );

    if (colorise) {
      console.log("INFO : Image is bnw, starting to colorize");

      fs.writeFileSync("/tmp/bnw.jpg", fileData.Body);

      const coloriseResult = await coloriseImage();
      console.log(
        "INFO : Image colorised Successfully, fetching from OpenAI Url",
        coloriseResult.output_url,
      );

      console.log("INFO : Calling OpenAI API to colorise");

      const openAiResponse = await axios.get(coloriseResult.output_url, {
        responseType: "arraybuffer",
      });

      const colrisedImage = Buffer.from(openAiResponse.data);

      await putDataInS3({
        Body: colrisedImage,
        Bucket: `${destinationBucketName}/${memoryID}/${mediaID}/images`,
        ContentType: "image/jpeg",
        Key: `colorised_${mediaID}.jpg`,
      });

      console.log("INFO : Image fetched successfully, creating thumbnail");

      response["thumbUrl"] = [];
      for (const thumbSize of thumbSizes) {
        await createThumbnailsAndUpload(
          thumbSize,
          colrisedImage,
          response["thumbUrl"],
          destinationBucketName,
          memoryID,
          mediaID,
        );
      }
    } else {
      response["thumbUrl"] = [];
      for (const thumbSize of thumbSizes) {
        await createThumbnailsAndUpload(
          thumbSize,
          fileData.Body,
          response["thumbUrl"],
          destinationBucketName,
          memoryID,
          mediaID,
        );
      }
    }
    response.contentType = "image";
  } else {
    console.log(
      `INFO : processImagesAndPdf : uploading ${name}.pdf to S3 location :${destinationBucketName}/${memoryID}/${mediaID}/pdf`,
    );
    response["originalPdfUrl"] = await putDataInS3({
      Body: fileData.Body,
      Bucket: `${destinationBucketName}/${memoryID}/${mediaID}/pdf`,
      ContentType: "application/pdf",
      Key: `${mediaID}.pdf`,
    });
    console.log(`INFO : original pdf uploaded to S3`);

    fs.writeFileSync("/tmp/temp.pdf", fileData.Body);
    console.log(`INFO : Converting pdf to png using ghostscript`);
    await new Promise<void>(function (resolve, reject) {
      gs()
        .batch()
        .nopause()
        .option(`-r${50 * 2}`)
        .option("-dDownScaleFactor=2")
        .executablePath("lambda-ghostscript/bin/./gs")
        .device("png16m")
        .output(`/tmp/temp.png`)
        .input(`/tmp/temp.pdf`)
        .exec(function (err, stdout, stderr) {
          if (!err) {
            console.log("gs executed w/o error");
            console.log("stdout", stdout);
            console.log("stderr", stderr);
            resolve();
          } else {
            console.log("gs error:", err);
            reject(err);
          }
        });
    }).then(() => {
      console.log("INFO : PNG created at /tmp/temp.png");
    });

    console.log(`INFO : Creating thumbnail from pdf image`);
    const pdfThumbBuffer = await createThumbnailForPdf(
      pdfThumbSize,
      "/tmp/temp.png",
    );
    console.log("INFO : PDF thumbnail created");

    console.log(
      `INFO : processImagesAndPdf : uploading pdf thumbnail to S3 location ${destinationBucketName}/${memoryID}/${mediaID}/pdf`,
    );
    response["thumbUrl"] = await putDataInS3({
      Body: pdfThumbBuffer,
      Bucket: `${destinationBucketName}/${memoryID}/${mediaID}/pdf`,
      ContentType: "image/jpeg",
      Key: `thumb_${pdfThumbSize}_${mediaID}.jpg`,
    });

    console.log(`INFO : pdf thumbnail uploaded to S3`);
    response.contentType = "pdf";
  }

  return response;
}

export { createAndUploadThumbnails };
