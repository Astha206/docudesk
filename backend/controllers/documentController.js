const Document = require("../models/document.js")

const {createDocumentSchema} = require("../validators/documentValidator.js")

async function createDocument(req,res,next){
    try{

    const parsed = createDocumentSchema.safeParse(req.body)
    if(!parsed.success){
        return res.status(400).json({error : parsed.error.flatten()})
    }

    const doc = await Document.create(parsed.data);
    res.status(201).json(doc)

    }

    catch(err){
        next(err);
    }

}

async function uploadDocument(req,res,next){
    try{
        if(!req.file){
            return res.status(400).json({error:"Please upload a JPG or PNG file"});
        }
    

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

async function getDocumentImage(req,res,next){
    try{
        const doc = await Document.findById(req.params.id);
        if(!doc){
            return res.status(400).json({error:"Document not found"})
        }

        res.sendFile(path.resolve(doc.filePath))
    }
    catch(err){
        next(err);
        
    }
}

module.exports = {createDocument,uploadDocument,getDocumentImage}