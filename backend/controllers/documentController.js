
// decision maker for document endpoints

const Document = require("../models/document.js")
const {createDocumentSchema} = require("../validators/documentValidator.js")
const path = require("path") // 


// Validates metadata wtith zod then creates a document record directly in mongoDB
async function createDocument(req,res,next){
    try{

    const parsed = createDocumentSchema.safeParse(req.body)
    if(!parsed.success){
        return res.status(400).json({error : parsed.error.flattenError()}) // formats errors
    }

    const doc = await Document.create(parsed.data);
    res.status(201).json(doc)

    }

    catch(err){
        next(err); // passed to the 4 argument handler in server.js
    }

}


//verifies a file exists,
async function uploadDocument(req,res,next){
    try{
        if(!req.file){
            return res.status(400).json({error:"Please upload a JPG or PNG file"});
        }
    
    // standard multer properties 
    const doc = await Document.create({
    originalName: req.file.originalname,
      filePath: req.file.path,
      mimeType: req.file.mimetype,
      status: "uploaded",

    })
    res.status(201).json(doc)
    }
    catch(err){
        next(err);


    }
}

// Fetches the document record by :id and streams its stored file from disk.
async function getDocumentImage(req,res,next){
    try{
        const doc = await Document.findById(req.params.id);
        if(!doc){
            return res.status(400).json({error:"Document not found"})
        }
    // doc.filePath is Multer's saved disk path; path.resolve() turns it into an
    // absolute OS path, and res.sendFile() reads + streams it with Content-Type.
        res.sendFile(path.resolve(doc.filePath)) 
    }
    catch(err){
        next(err);
        
    }
}

module.exports = {createDocument,uploadDocument,getDocumentImage}