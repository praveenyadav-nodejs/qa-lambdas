import sharp from "sharp";
import { putDataInS3 } from "./S3Util";

async function createThumbnailForImage(size: number, image: Buffer) {
  const metaData = await sharp(image).metadata();
  let result = null;
  if (metaData.width && metaData.width > size) {
    result = await sharp(image)
      .resize(size)
      .toFormat("jpeg", { quality: 80 })
      .toBuffer();
  }
  return result;
}

async function createThumbnailForPdf(size: number, pdf: string) {
  const result = await sharp(pdf)
    .resize(size)
    .toFormat("jpeg", { quality: 80 })
    .toBuffer();
  return result;
}

async function createThumbnailsAndUpload(
  thumbSize: number,
  imgBody: Buffer,
  urlList: Array<Record<number, string>>,
  destinationBucketName: string,
  memoryId: string | number,
  mediaId: string | number,
) {
  console.log(
    `INFO : createThumbnailsAndUpload :  Resizing image to thumbnail size : ${thumbSize}`,
  );

  const imgBuffer = await createThumbnailForImage(thumbSize, imgBody);

  if (imgBuffer != null) {
    console.log(`INFO : createThumbnailsAndUpload :  Image Resized`);
    console.log(
      `INFO : createThumbnailsAndUpload : Uploading thumbnail to S3 location : ${destinationBucketName}/${memoryId}/${mediaId}`,
    );
    urlList.push({
      [thumbSize]: await putDataInS3({
        Body: imgBuffer,
        Bucket: `${destinationBucketName}/${memoryId}/${mediaId}/images`,
        ContentType: "image/jpeg",
        Key: `thumb_${thumbSize}_${mediaId}.jpg`,
      }),
    });
    console.log(`INFO :  Thumbnail uploaded`);
  }
}

export { createThumbnailsAndUpload, createThumbnailForPdf };
