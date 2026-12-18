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

module.exports = {createDocument}