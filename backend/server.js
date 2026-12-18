require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const Document = require("./models/document.js")
const documentRoutes = require("./routes/documentRoutes");

const app = express();
const PORT = 3000;
const MONGO_URI = process.env.MONGODB_URI


app.use(express.json());
app.use(documentRoutes);



app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
})

// app.post("/echo", (req, res) => {
//     res.status(200).json({ received: req.body })
// })

// app.post("/documents", async (req,res) => {
//     try{
//         const {originalName, filePath, status} = req.body;
//         const doc = await Document.create({
//             originalName, filePath, status
//         });
//         res.status(201).json(doc)

//     }
//     catch(err){

//         res.status(400).json({error : err.message})
//     }
// })


app.get("/documents", async (req,res) =>{
    try{
        const docs = await Document.find().sort({createdAt :  -1})
        res.status(200).json(docs)
    }
    catch(err){
        res.status(500).json({error: err.message})
    }

})


app.use((req, res) => {
    res.status(404).json({ error: "route not found" })

}
)


app.use((err,req,res,next) =>{
    console.error(err)
    const status = err.statusCode || 500
    res.status(status).json({error :err.message || "Internal server error"})
})


async function startServer(){

    if(!MONGO_URI){
        console.error("Missing MONGO_URI in .env");
        process.exit(1);   
    }

    try{
        await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB Atlas");

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });

    }
    catch(err){
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
    }

}

startServer()





