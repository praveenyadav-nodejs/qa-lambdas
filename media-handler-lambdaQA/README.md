# AWS Lambda to process media

We are going to use this lambda to save media associated in the memory to Amazon S3 locations. Apart from storing files in S3, this lambda will also perform following media conversion tasks :

1. All images to thumbnails of size 700x700. Original will be saved in glacier, the thumbnails will be stored in S3.
   Thumbnail location : {BucketName}/images/thumbnails
2. All pdf files will also be converted to thumbnais. Both original and thumbnails will be stored in S3.
   Thumbnail location : {BucketName}/pdf/thumbnails
   Original location : {BucketName}/original
3. All audio files will be converted to mp3 format. Both original and Mp3 will be stored in S3.
   Mp3 : {BucketName}/mp3
   original : {BucketName}/original

# Conversion Details :

## Image to thumbnail conversion

We are using `sharp` library to create thumbnails from images.
There are some considerations while using sharp library on AWS as mentioned on the sharp website here : https://sharp.pixelplumbing.com/install#aws-lambda

1. Install the sharp library simply by : `npm install sharp`
2. After local development and before uploading to lambda, we need to run : `rm -rf node_modules/sharp`
3. After Step 2. Run : `SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm install --arch=x64 --platform=linux --libc=glibc sharp`

If we dont follow these steps before uploading, AWS environment wont identify the sharp installation and it will fail.

## PDF to thumbnail conversion

PDF to thumbnail conversion is a 2 part process.
PDF - converted to -> image - converted to -> thumbnail.

To convert the thumbnail to image we are using `ghostscript`. `ghostscript` is stored in the folder : `lambda-ghostscript` on the root of the project.
We need to upload the ghostscript folder unzipped to AWS, otherwise the conversion wont work.

After the pdf is converted to image, we are using sharp to create its thumbnails similar to what we are doing to images.

## Audio to MP3 converison

Audio to Mp3 conversion can only be done by using FFMPEG library. The challenge with using this library is that it needs a linux environment to work.
The workaround we found was using a static FFMPEG image from here : https://johnvansickle.com/ffmpeg/

This FFMPEG static build needs to be downloaded and stored with the code UNZIPPED.

This simulates a terminal environment on AWS lambda and runs the audio conversion. This inflates the size of the code to 80 MB but I was unable to find a workaround to this.
To simulate the terminal environment, We are going to use `ncp`.

## Local development.

1. Locally if you want to test this, you need to install FFMPEG and Ghostscript on your local machine and change the pointings in the code to your local locations.

## Before Uploading to AWS

1. Follow the steps mentioned in Sharp installation
2. Zip the code using the following command : `zip -r deploy.zip ./ -x '*.git*'` . If you use any compressing utility like 7zip of winrar, AWS wont recognize the code and it wont work.
3. Upload the zipped code in either S3 or directly to Lambda.

Build the TypeScript first with `npm run package`. Lambda runtime is `nodejs26.x`. Handler is `dist/index.handler`.
