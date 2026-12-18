const multer = require("multer")
const fs = require("fs")
const path = require("path")

const uploadDir = path.join(__dirname,"..","uploads")
fs.mkdirSync(uploadDir,{recursive : true})

const storage = multer.diskStorage({
    destination : (req,file,cb) => cb(null,uploadDir),
    filename :(req,file,cb) =>{
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g,"_");
        cb(null,'${Date.now()}-${safeName');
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
