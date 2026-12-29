
//It configures Multer to ensure the uploads folder exists - save to disk 
// and to safely save, filter (JPG/PNG only), rename, and size-limit (5 MB) uploaded files on disk.
const multer = require("multer")

//built-in file system module for reading, writing, creating, and deleting files and directories on disk.
const fs = require("fs")

//Node.js's built-in path utility
const path = require("path")

//__dirname - middleware/ .. - backend
const uploadDir = path.join(__dirname,"..","uploads")

// Make the folder if it isn't there yet (and don't crash if it already exists).
fs.mkdirSync(uploadDir,{recursive : true})


//
const storage = multer.diskStorage({
    destination : (req,file,cb) => cb(null,uploadDir),
    filename :(req,file,cb) =>{
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g,"_");
        cb(null,`${Date.now()}-${safeName}`);
    }
})

const fileFilter =(req,file,cb) =>{
    const allowed =["image/jpeg", "image/png"];
    if (allowed.includes(file.mimetype)){
        cb(null,true);

}else{
    cb(new Error("Only JPG and PNG files are allowed"),false);
}

}

const upload = multer({
    storage,
    fileFilter,
    limits : {fileSize : 5*1024*1024}
})

module.exports = {upload};
